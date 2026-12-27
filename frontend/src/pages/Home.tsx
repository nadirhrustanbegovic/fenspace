import { useEffect, useState } from "react";
import { Link } from "react-router";
import { sendJson } from "../api.ts";
import ActivityList from "../components/ActivityList.tsx";
import CourseRows from "../components/CourseRows.tsx";
import FormField from "../components/FormField.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { useAuth } from "../hooks/useAuth.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { yearOfStudyLabel } from "../labels.ts";
import type { HomeView } from "../types.ts";
import { filterCourses } from "./Courses.tsx";
import styles from "./Home.module.css";

/** From this many followed courses, Home offers a quick filter. */
const FILTER_FROM = 6;

/**
 * Home (/dashboard, D-40): the courses the student follows, what's new in them, and what
 * happened to their own posts ("For you"). "New" marks what arrived since the last visit.
 */
export default function Home() {
  usePageTitle("Home");
  const { viewer } = useAuth();
  const { state, reload } = useApiData<HomeView>("/api/home");
  const [filter, setFilter] = useState("");

  // Once Home has been shown, what it listed counts as seen. The server never moves the mark
  // backwards, so loading Home twice changes nothing.
  const computedAt = state.status === "success" ? state.data.computedAt : null;
  useEffect(() => {
    if (computedAt !== null) {
      sendJson("PUT", "/api/home/seen", { upTo: computedAt });
    }
  }, [computedAt]);

  if (viewer === null) {
    return null;
  }
  const firstName = viewer.displayName.split(" ")[0];
  const details = [viewer.programName, yearOfStudyLabel(viewer.yearOfStudy) ?? ""].filter(
    (part) => part !== "",
  );

  return (
    <>
      <h1 className={styles.greeting}>Welcome back, {firstName}</h1>
      <p className={styles.details}>{details.join(" · ")}</p>

      {state.status === "loading" ? <p className="loading">Loading…</p> : null}
      {state.status === "error" ? (
        <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />
      ) : null}
      {state.status === "success" ? (
        <>
          <section aria-labelledby="your-courses" className={styles.section}>
            <h2 id="your-courses">Your courses</h2>
            {state.data.courses.length === 0 ? (
              <div className="empty-state">
                <h3>Follow the courses you're taking</h3>
                <p>
                  They'll show up here with their notes, Q&amp;A and what's new in them. You can
                  follow a course in Courses or on the course's page.
                </p>
                <Link to="/courses" className="button">
                  Find your courses
                </Link>
              </div>
            ) : (
              <>
                <p className={styles.count}>
                  {pluralize(state.data.courses.length, "course")} you follow ·{" "}
                  <Link to="/courses">Follow more</Link>
                </p>
                {state.data.courses.length >= FILTER_FROM ? (
                  <div className={styles.filter}>
                    <FormField id="home-filter" label="Filter your courses">
                      <input
                        id="home-filter"
                        type="search"
                        className="input"
                        value={filter}
                        maxLength={100}
                        placeholder="Course code or title"
                        onChange={(event) => setFilter(event.target.value)}
                      />
                    </FormField>
                  </div>
                ) : null}
                <CourseList courses={state.data.courses} filter={filter} />
              </>
            )}
          </section>

          <section aria-labelledby="for-you" className={styles.section}>
            <h2 id="for-you">For you</h2>
            {state.data.forYou.length > 0 ? (
              <ActivityList items={state.data.forYou} label="Activity on your posts" />
            ) : (
              <div className="empty-state">
                <h3>Nothing for you yet</h3>
                <p>
                  Answers to your questions, replies to your answers and accepted answers show up
                  here.
                </p>
              </div>
            )}
          </section>

          <section aria-labelledby="recent-activity" className={styles.section}>
            <h2 id="recent-activity">Recent activity</h2>
            {state.data.recent.length > 0 ? (
              <ActivityList items={state.data.recent} label="Recent activity in your courses" />
            ) : (
              <div className="empty-state">
                <h3>Nothing new yet</h3>
                <p>
                  {state.data.courses.length > 0
                    ? "New notes, questions and answers in the courses you follow will appear here."
                    : "Follow your courses to see their new notes, questions and answers here."}
                </p>
              </div>
            )}
          </section>
        </>
      ) : null}
    </>
  );
}

function CourseList({ courses, filter }: { courses: HomeView["courses"]; filter: string }) {
  const shown = filterCourses(courses, filter, "");
  if (shown.length === 0) {
    return (
      <div className="empty-state">
        <h3>None of your courses match</h3>
        <p>Courses lists every course, including the ones you don't follow.</p>
        <Link to="/courses" className="button button-outline">
          Search all courses
        </Link>
      </div>
    );
  }
  return <CourseRows courses={shown} label="Courses you follow" />;
}
