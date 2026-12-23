"use client";

import { SearchX } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { foldForSearch } from "@/domain/text";
import { pluralize } from "@/lib/format";
import type { CourseDirectoryEntry } from "@/server/services/course-service";
import { CourseSectionLinks, courseSummary } from "./course-links";
import { FollowButton } from "./follow-button";

/** From this many followed courses, Home offers a quick filter. */
export const HOME_FILTER_FROM = 6;

/** The courses the viewer follows (D-40), with Notes and Q&A buttons. */
export function YourCourses({ courses }: { courses: CourseDirectoryEntry[] }) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const folded = foldForSearch(deferredQuery.trim());
  // Every word must appear somewhere, so "intro prog" finds "Introduction to Programming".
  const words = folded.split(/\s+/).filter(Boolean);
  const shown = words.length
    ? courses.filter((course) => {
        const haystack = foldForSearch(`${course.code} ${course.title}`);
        return words.every((word) => haystack.includes(word));
      })
    : courses;

  return (
    <div className="flex flex-col gap-3">
      {courses.length >= HOME_FILTER_FROM ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={inputId}>Filter your courses</Label>
          <Input
            id={inputId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Course code or title"
            className="h-10 sm:max-w-sm"
            maxLength={100}
          />
          <p className="sr-only" aria-live="polite">
            {folded ? pluralize(shown.length, "matching course") : ""}
          </p>
        </div>
      ) : null}

      {shown.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="None of your courses match"
          description="Courses lists every course, including ones you don't follow."
          action={
            <Link
              href={`/courses?q=${encodeURIComponent(query.trim())}`}
              className="text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              Search all courses
            </Link>
          }
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-sm">
          {shown.map((course) => (
            <li
              key={course.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-sm font-semibold text-primary-strong">{course.code}</p>
                <p className="font-medium text-foreground">{course.title}</p>
                <p className="text-sm text-muted-foreground">{courseSummary(course)}</p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <CourseSectionLinks entry={course} />
                <FollowButton
                  courseId={course.id}
                  courseName={`${course.code} ${course.title}`}
                  following={course.following}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
