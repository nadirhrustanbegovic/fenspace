import { FileSearch, Info } from "lucide-react";
import type { Course, CourseOverview, CourseOverviewSection } from "@/domain/catalog";
import { EmptyState } from "@/components/feedback/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { DifficultyView } from "@/server/services/rating-service";
import { DifficultyPanel } from "./difficulty-panel";
import { SourceBadge } from "./source-badge";

const SECTION_TITLES: Record<CourseOverviewSection["kind"], string> = {
  assessment: "Assessment",
  attendance: "Attendance",
  resources: "Recommended resources",
  advice: "Study advice",
};

function OverviewSection({ section }: { section: CourseOverviewSection }) {
  return (
    <section className="flex flex-col gap-2 border-t pt-4 first:border-0 first:pt-0">
      <h3 className="font-semibold text-foreground">{SECTION_TITLES[section.kind]}</h3>
      <SourceBadge source={section.source} note={section.sourceNote} />
      {section.kind === "assessment" ? (
        <table className="w-full max-w-md text-sm">
          <caption className="sr-only">Assessment components and weights</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Component</th>
              <th scope="col">Weight</th>
            </tr>
          </thead>
          <tbody>
            {section.items.map((item) => (
              <tr key={item.component} className="border-b last:border-0">
                <td className="py-1.5 pr-4">{item.component}</td>
                <td className="py-1.5 text-right font-medium tabular-nums">
                  {item.weightPercent}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : section.kind === "resources" ? (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          {section.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">{section.text}</p>
      )}
    </section>
  );
}

export function OverviewTab({
  course,
  overview,
  difficulty,
  selectedOfferingId,
  selectedLabel,
}: {
  course: Course;
  overview: CourseOverview | null;
  difficulty: DifficultyView;
  selectedOfferingId: string | null;
  selectedLabel: string | null;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-6">
        <section
          aria-labelledby={`about-${course.id}`}
          className="flex flex-col gap-2 rounded-xl border bg-card p-5 shadow-sm"
        >
          <h2 id={`about-${course.id}`} className="text-lg font-semibold text-brand-navy">
            About this course
          </h2>
          <SourceBadge source="official" note="Course catalog" />
          <p className="text-sm">{course.description ?? "No description available."}</p>
        </section>

        <section
          aria-labelledby={`overview-${course.id}`}
          className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm"
        >
          <h2 id={`overview-${course.id}`} className="text-lg font-semibold text-brand-navy">
            {selectedLabel ? `${selectedLabel} overview` : "Semester overview"}
          </h2>
          {overview && overview.sections.length > 0 ? (
            overview.sections.map((section) => (
              <OverviewSection key={`${section.kind}-${section.sourceNote}`} section={section} />
            ))
          ) : (
            <EmptyState
              icon={FileSearch}
              title="No overview for this semester yet"
              description="Assessment and attendance details appear here once they have been added."
              className="py-6"
            />
          )}
        </section>

        <Alert>
          <Info aria-hidden />
          <AlertTitle>Always check the current syllabus.</AlertTitle>
          <AlertDescription>
            The syllabus is the authoritative source for assessment details. Student-reported
            information reflects personal experience and may be out of date.
          </AlertDescription>
        </Alert>
      </div>

      <DifficultyPanel
        courseId={course.id}
        difficulty={difficulty}
        selectedOfferingId={selectedOfferingId}
        selectedLabel={selectedLabel}
      />
    </div>
  );
}
