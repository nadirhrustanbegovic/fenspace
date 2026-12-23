import { Search, SearchX } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { pluralize } from "@/lib/format";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import type { CourseDirectoryEntry } from "@/server/services/course-service";
import { CourseSectionLinks, courseSummary } from "./course-links";
import { FollowButton } from "./follow-button";

const DIRECTORY_PATH = "/courses";

function CourseCard({ entry }: { entry: CourseDirectoryEntry }) {
  return (
    <article className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-semibold text-primary-strong">{entry.code}</p>
          <h2 className="font-semibold text-foreground">{entry.title}</h2>
        </div>
        <FollowButton
          courseId={entry.id}
          courseName={`${entry.code} ${entry.title}`}
          following={entry.following}
        />
      </div>
      <p className="text-sm text-muted-foreground">{courseSummary(entry)}</p>
      <div className="mt-auto pt-1">
        <CourseSectionLinks entry={entry} />
      </div>
    </article>
  );
}

/** Searchable directory of every course, on the Courses page. */
export async function CourseDirectory({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const search = (firstParam(params.q) ?? "").trim().slice(0, 100);
  const programId = firstParam(params.program) ?? "";
  const { courses, catalog } = await services();
  const [entries, programGroups] = await Promise.all([
    courses.listDirectory(viewer, {
      search: search || undefined,
      programId: programId || undefined,
    }),
    catalog.listProgramGroups(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Form
        action={DIRECTORY_PATH}
        role="search"
        className="grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-[1fr_16rem_auto] sm:items-end"
      >
        <Field>
          <FieldLabel htmlFor="course-search">Search courses</FieldLabel>
          <Input
            id="course-search"
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Course code or title, e.g. CSX 101"
            className="h-10"
            maxLength={100}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="course-program">Program</FieldLabel>
          <NativeSelect
            id="course-program"
            name="program"
            defaultValue={programId}
            size="lg"
            className="w-full"
          >
            <NativeSelectOption value="">All programs</NativeSelectOption>
            {programGroups.map((group) => (
              <NativeSelectOptGroup key={group.facultyId} label={group.facultyName}>
                {group.programs.map((program) => (
                  <NativeSelectOption key={program.id} value={program.id}>
                    {program.name}
                  </NativeSelectOption>
                ))}
              </NativeSelectOptGroup>
            ))}
          </NativeSelect>
        </Field>
        <Button type="submit" size="lg" className="h-10">
          <Search data-icon="inline-start" aria-hidden />
          Search
        </Button>
      </Form>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {pluralize(entries.length, "course")}
        {search ? ` matching “${search}”` : ""}
      </p>

      {entries.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No courses found"
          description="Try a different code or title, or clear the program filter."
          action={
            <Button asChild variant="outline">
              <Link href={DIRECTORY_PATH}>Clear filters</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <li key={entry.id}>
              <CourseCard entry={entry} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
