import { Gauge, ShieldCheck } from "lucide-react";
import { DIFFICULTY_LABELS, type RatingSummary } from "@/domain/ratings";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DifficultyView } from "@/server/services/rating-service";
import { rateDifficultyAction } from "./actions";
import { RatingForm } from "./rating-form";

function difficultyLabel(average: number): string {
  return DIFFICULTY_LABELS[Math.min(5, Math.max(1, Math.round(average)))] ?? "";
}

function SummaryText({ summary }: { summary: RatingSummary }) {
  if (summary.status === "insufficient") {
    return <span className="text-muted-foreground">Not enough ratings yet</span>;
  }
  return (
    <span>
      <span className="font-semibold text-foreground">{summary.average.toFixed(1)}</span>
      <span className="text-muted-foreground"> / 5 · {difficultyLabel(summary.average)}</span>
      <span className="block text-xs text-muted-foreground">
        {pluralize(summary.count, "rating")}
      </span>
    </span>
  );
}

/**
 * Difficulty by instructor and semester. Only aggregates are shown, and only once enough
 * students have rated; a student's own rating is visible to that student alone.
 */
export function DifficultyPanel({
  courseId,
  difficulty,
  selectedOfferingId,
  selectedLabel,
}: {
  courseId: string;
  difficulty: DifficultyView;
  selectedOfferingId: string | null;
  selectedLabel: string | null;
}) {
  const selectedRows = difficulty.rows.filter((row) => row.offeringId === selectedOfferingId);
  const rateable = selectedRows.filter((row) => row.canRate);
  const overall = difficulty.overall;

  return (
    <section
      aria-labelledby={`difficulty-${courseId}`}
      className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-5 shadow-sm"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2
            id={`difficulty-${courseId}`}
            className="flex items-center gap-2 text-lg font-semibold text-brand-navy"
          >
            <Gauge className="size-5" aria-hidden />
            Difficulty
          </h2>
          <p className="text-sm text-muted-foreground">
            Rated by students on a scale from 1 (very easy) to 5 (very difficult).
          </p>
        </div>
        <div className="shrink-0 rounded-lg bg-muted px-4 py-2 text-sm whitespace-nowrap">
          <span className="block text-xs font-medium text-muted-foreground uppercase">
            All semesters
          </span>
          {overall.status === "available" ? (
            <span>
              <span className="text-2xl font-semibold text-brand-navy">
                {overall.average.toFixed(1)}
              </span>
              <span className="text-muted-foreground">
                {" "}
                / 5 · {difficultyLabel(overall.average)}
              </span>
              <span className="block text-xs text-muted-foreground">
                from {pluralize(overall.count, "rating")}
              </span>
            </span>
          ) : (
            <span className="font-medium text-muted-foreground">Not enough ratings yet</span>
          )}
        </div>
      </div>

      {difficulty.rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[26rem] text-left text-sm">
            <caption className="sr-only">Difficulty by semester and instructor</caption>
            <thead className="border-b text-xs text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Semester
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Instructor
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Difficulty
                </th>
                <th scope="col" className="py-2 font-medium">
                  Your rating
                </th>
              </tr>
            </thead>
            <tbody>
              {difficulty.rows.map((row) => (
                <tr
                  key={`${row.offeringId}-${row.instructorId}`}
                  className={cn(
                    "border-b last:border-0",
                    row.offeringId === selectedOfferingId && "bg-accent/50",
                  )}
                >
                  <td className="py-2.5 pr-4 align-top">{row.periodLabel}</td>
                  <td className="py-2.5 pr-4 align-top">{row.instructorName}</td>
                  <td className="py-2.5 pr-4 align-top">
                    <SummaryText summary={row.summary} />
                  </td>
                  <td className="py-2.5 align-top text-muted-foreground">
                    {row.yourScore ? (
                      <span className="text-foreground">
                        {row.yourScore} · {DIFFICULTY_LABELS[row.yourScore]}
                      </span>
                    ) : (
                      "–"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        Averages appear once at least {difficulty.threshold} students have rated. Individual ratings
        are never shown to anyone else.
      </p>

      {selectedOfferingId && selectedLabel && rateable.length > 0 ? (
        <div className="border-t pt-5">
          <h3 className="mb-3 font-semibold text-foreground">Rate {selectedLabel}</h3>
          <RatingForm
            periodLabel={selectedLabel}
            instructors={rateable.map((row) => ({
              id: row.instructorId,
              name: row.instructorName,
              yourScore: row.yourScore,
            }))}
            action={rateDifficultyAction.bind(null, selectedOfferingId)}
          />
        </div>
      ) : selectedRows.length > 0 &&
        selectedRows.every((row) => row.periodStatus === "upcoming") ? (
        <p className="border-t pt-5 text-sm text-muted-foreground">
          You can rate {selectedLabel} once the semester has started.
        </p>
      ) : null}
    </section>
  );
}
