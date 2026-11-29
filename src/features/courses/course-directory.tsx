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

export type DirectoryMode = "notes" | "qa" | "courses";

const MODE_PATH: Record<DirectoryMode, "/notes" | "/qa" | "/courses"> = {
  notes: "/notes",
  qa: "/qa",
  courses: "/courses",
};

function CourseCard({ entry, mode }: { entry: CourseDirectoryEntry; mode: DirectoryMode }) {
  const name = `${entry.code} ${entry.title}`;
  const notesHref = `/courses/${encodeURIComponent(entry.id)}/notes`;
  const qaHref = `/courses/${encodeURIComponent(entry.id)}/qa`;

  return (
    <article className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-semibold text-primary">{entry.code}</p>
        <h2 className="font-semibold text-foreground">{entry.title}</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        {entry.latestPeriodLabel ? `Latest: ${entry.latestPeriodLabel}` : "No semesters listed yet"}
        {" · "}
        {pluralize(entry.noteCount, "note")}
      </p>
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {mode !== "qa" ? (
          <Button asChild size="sm" variant={mode === "notes" ? "default" : "outline"}>
            <Link href={notesHref} aria-label={`Study notes for ${name}`}>
              Study notes
            </Link>
          </Button>
        ) : null}
        {mode !== "notes" ? (
          <Button asChild size="sm" variant={mode === "qa" ? "default" : "outline"}>
            <Link href={qaHref} aria-label={`Course Q&A for ${name}`}>
              Course Q&amp;A
            </Link>
          </Button>
        ) : null}
      </div>
    </article>
  );
}

/** Searchable course directory, shared by Study Notes, Course Q&A and My Courses. */
export async function CourseDirectory({
  mode,
  searchParams,
}: {
  mode: DirectoryMode;
  searchParams: SearchParams;
}) {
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
  const path = MODE_PATH[mode];

  return (
    <div className="flex flex-col gap-6">
      <Form
        action={path}
        role="search"
        className="grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-[1fr_16rem_auto] sm:items-end"
      >
        <Field>
          <FieldLabel htmlFor={`course-search-${mode}`}>Search courses</FieldLabel>
          <Input
            id={`course-search-${mode}`}
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Course code or title, e.g. CSX 101"
            className="h-10"
            maxLength={100}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`course-program-${mode}`}>Program</FieldLabel>
          <NativeSelect
            id={`course-program-${mode}`}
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
              <Link href={path}>Clear filters</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <li key={entry.id}>
              <CourseCard entry={entry} mode={mode} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
