import { History } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import type { CourseContext } from "@/server/services/course-service";
import { FollowButton } from "./follow-button";

export type CourseSection = "notes" | "qa";

export function courseSectionHref(
  courseId: string,
  section: CourseSection,
  offeringId?: string | null,
): string {
  const base = `/courses/${encodeURIComponent(courseId)}/${section}`;
  return offeringId ? `${base}?offering=${encodeURIComponent(offeringId)}` : base;
}

/**
 * Course title, semester switcher and the Notes / Q&A switch. Switching sections keeps
 * the selected course and semester.
 */
export function CourseHeader({
  context,
  section,
  actions,
}: {
  context: CourseContext;
  section: CourseSection;
  actions?: React.ReactNode;
}) {
  const { course, offerings, selected } = context;
  const sections: { id: CourseSection; label: string }[] = [
    { id: "notes", label: "Study notes" },
    { id: "qa", label: "Course Q&A" },
  ];

  return (
    <header className="flex flex-col gap-5">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link
              href="/courses"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Courses
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-medium text-foreground">
            {course.code}
          </li>
        </ol>
      </nav>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-primary-strong">{course.code}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-balance text-brand-ink sm:text-3xl">
            {course.title}
          </h1>
          {selected ? (
            <p className="text-sm text-muted-foreground">
              {selected.instructorNames.length > 0
                ? selected.instructorNames.join(", ")
                : "Instructor not listed"}{" "}
              · {selected.label}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <FollowButton
            courseId={course.id}
            courseName={`${course.code} ${course.title}`}
            following={context.following}
            size="default"
          />
          {actions}
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Course sections">
          <ul className="inline-flex rounded-lg bg-muted p-1">
            {sections.map((item) => {
              const current = item.id === section;
              return (
                <li key={item.id}>
                  <Link
                    href={courseSectionHref(course.id, item.id, selected?.id)}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                      current && "bg-card text-brand-ink shadow-sm",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {offerings.length > 0 ? (
          <nav aria-label="Semester">
            <ul className="flex flex-wrap gap-2">
              {offerings.map((offering) => {
                const current = offering.id === selected?.id;
                return (
                  <li key={offering.id}>
                    <Link
                      href={courseSectionHref(course.id, section, offering.id)}
                      aria-current={current ? "true" : undefined}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium text-muted-foreground transition-colors hover:border-primary-strong hover:text-foreground",
                        current && "border-primary-strong bg-accent text-brand-ink",
                      )}
                    >
                      {offering.label}
                      {offering.status === "current" ? (
                        <span className="text-xs font-normal">(current)</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
      </div>

      {selected && selected.status !== "current" ? (
        <Alert>
          <History aria-hidden />
          <AlertTitle>
            {selected.status === "past"
              ? `You're viewing ${selected.label}, a past semester.`
              : `${selected.label} hasn't started yet.`}
          </AlertTitle>
          <AlertDescription>
            {selected.status === "past"
              ? "Content from earlier semesters stays available, but the course, instructors and assessments may have changed since."
              : "Notes for this semester will appear once teaching starts."}
          </AlertDescription>
        </Alert>
      ) : null}
    </header>
  );
}
