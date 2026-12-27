import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { sendJson } from "../api.ts";
import CourseRows from "../components/CourseRows.tsx";
import FormField, { describedBy } from "../components/FormField.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { ProfileLists, ProfileSummary } from "../components/ProfileContent.tsx";
import { useApiData } from "../hooks/useApiData.ts";
import { useAuth } from "../hooks/useAuth.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { usePrograms } from "../hooks/usePrograms.ts";
import { formatDate } from "../format.ts";
import { YEAR_OF_STUDY_OPTIONS } from "../labels.ts";
import { profilePath } from "../paths.ts";
import type { FieldErrors, OwnProfile } from "../types.ts";
import styles from "./Profile.module.css";

/**
 * Your profile (/profile, D-40): how others see you, your program and year (which you can
 * change), the courses you follow and the private details only you see, including posts a
 * moderator hid and why (D-51).
 */
export default function Profile() {
  usePageTitle("Your profile");
  const { state, reload } = useApiData<OwnProfile>("/api/profile");

  return (
    <>
      <h1 className="page-title">Your profile</h1>
      <p className="page-description">
        Your details, the courses you follow and what you've shared.
      </p>
      {state.status === "loading" ? <p className="loading">Loading…</p> : null}
      {state.status === "error" ? (
        <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />
      ) : null}
      {state.status === "success" ? <ProfileBody profile={state.data} onSaved={reload} /> : null}
    </>
  );
}

function ProfileBody({ profile, onSaved }: { profile: OwnProfile; onSaved: () => void }) {
  return (
    <div className={styles.body}>
      <ProfileSummary profile={profile} heading={false}>
        <p className={styles.publicLink}>
          <Link to={profilePath(profile.profileId)}>See your public profile</Link>
        </p>
      </ProfileSummary>

      <section aria-labelledby="edit-profile" className={`card ${styles.panel}`}>
        <h2 id="edit-profile">Edit your profile</h2>
        <StudyForm profile={profile} onSaved={onSaved} />
      </section>

      <section aria-labelledby="followed-courses" className={styles.section}>
        <h2 id="followed-courses">Courses you follow</h2>
        {profile.followedCourses.length === 0 ? (
          <p className="muted">
            You don't follow any courses yet. <Link to="/courses">Find your courses</Link>
          </p>
        ) : (
          <CourseRows courses={profile.followedCourses} label="Courses you follow" />
        )}
      </section>

      <section aria-labelledby="private-details" className={`card ${styles.panel}`}>
        <h2 id="private-details">Private</h2>
        <p className="muted">Only you can see these details.</p>
        <p className={styles.detail}>
          <span className={styles.detailLabel}>Email</span> {profile.email}
        </p>
        <p className={styles.detail}>
          <span className={styles.detailLabel}>Role</span> {profile.roleLabel}
        </p>
      </section>

      {profile.hiddenPosts.length > 0 ? (
        <section aria-labelledby="hidden-posts" className={`card ${styles.panel}`}>
          <h2 id="hidden-posts">Hidden by a moderator</h2>
          <p className="muted">
            Only you can see this list. Other students no longer see these posts. Questions about a
            decision? Ask a moderator.
          </p>
          <ul className={styles.hiddenList}>
            {profile.hiddenPosts.map((post) => (
              <li key={post.key} className={styles.hiddenItem}>
                <p className={styles.hiddenTitle}>
                  {post.typeLabel} in {post.courseCode}: “{post.title}”
                </p>
                <p className={styles.hiddenReason}>
                  <span className={styles.detailLabel}>Reason</span> {post.reason}
                </p>
                <p className="muted">Hidden on {formatDate(post.hiddenAt)}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ProfileLists profile={profile} />
    </div>
  );
}

/** Program and year. The display name is corrected by an admin (D-40). */
function StudyForm({ profile, onSaved }: { profile: OwnProfile; onSaved: () => void }) {
  const programs = usePrograms();
  const { refresh } = useAuth();
  const [programId, setProgramId] = useState(String(profile.programId));
  const [yearOfStudy, setYearOfStudy] = useState(
    profile.yearOfStudy === null ? "" : String(profile.yearOfStudy),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setProblem(null);
    const result = await sendJson("PATCH", "/api/profile", {
      programId: programId,
      yearOfStudy: yearOfStudy,
    });
    setSaving(false);
    if (result.ok) {
      setErrors({});
      setSaved(true);
      // The header and Home show the program too.
      await refresh();
      onSaved();
    } else {
      setErrors(result.fields);
      setProblem(result.error);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={styles.form}>
      {saved ? (
        <p role="status" className="alert alert-success">
          Your profile was saved.
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="alert alert-error">
          {problem}
        </p>
      ) : null}
      <FormField
        id="profile-program"
        label="Study program"
        error={errors.programId ?? (programs.status === "error" ? programs.error : undefined)}
      >
        <select
          id="profile-program"
          className="input"
          value={programId}
          onChange={(event) => setProgramId(event.target.value)}
          aria-invalid={errors.programId ? true : undefined}
          aria-describedby={describedBy("profile-program", false, errors.programId)}
        >
          {programs.status === "success" ? (
            programs.groups.map((group) => (
              <optgroup key={group.facultyId} label={group.facultyName}>
                {group.programs.map((program) => (
                  <option key={program.id} value={String(program.id)}>
                    {program.name}
                  </option>
                ))}
              </optgroup>
            ))
          ) : (
            <option value={programId}>{profile.programName ?? "Loading programs…"}</option>
          )}
        </select>
      </FormField>
      <FormField id="profile-year" label="Year of study (optional)" error={errors.yearOfStudy}>
        <select
          id="profile-year"
          className="input"
          value={yearOfStudy}
          onChange={(event) => setYearOfStudy(event.target.value)}
          aria-invalid={errors.yearOfStudy ? true : undefined}
          aria-describedby={describedBy("profile-year", false, errors.yearOfStudy)}
        >
          <option value="">Prefer not to say</option>
          {YEAR_OF_STUDY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </FormField>
      <p className={`form-hint ${styles.nameHint}`}>
        Your name is shown as {profile.displayName}. To correct it, contact a FENSpace admin.
      </p>
      <button type="submit" className="button" disabled={saving}>
        {saving ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
