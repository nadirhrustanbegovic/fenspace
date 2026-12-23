import Link from "next/link";
import { Button } from "@/components/ui/button";
import { pluralize } from "@/lib/format";
import type { CourseDirectoryEntry } from "@/server/services/course-service";

// No server-only imports: Home's client-side course filter uses these too.

/** Buttons into a course's two sections, shared by the directory and Home. */
export function CourseSectionLinks({ entry }: { entry: CourseDirectoryEntry }) {
  const name = `${entry.code} ${entry.title}`;
  const base = `/courses/${encodeURIComponent(entry.id)}`;
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild size="sm">
        <Link href={`${base}/notes`} aria-label={`Study notes for ${name}`}>
          Study notes
        </Link>
      </Button>
      <Button asChild size="sm" variant="outline">
        <Link href={`${base}/qa`} aria-label={`Course Q&A for ${name}`}>
          Course Q&amp;A
        </Link>
      </Button>
    </div>
  );
}

/** "Latest: Fall 2026/27 · 4 notes" */
export function courseSummary(entry: CourseDirectoryEntry): string {
  return `${entry.latestPeriodLabel ? `Latest: ${entry.latestPeriodLabel}` : "No semesters listed yet"} · ${pluralize(entry.noteCount, "note")}`;
}
