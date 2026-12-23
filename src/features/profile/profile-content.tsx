import { EyeOff, FileText, MessageCircleQuestion, MessagesSquare } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { AnimalAvatar } from "@/components/brand/animal-avatar";
import { Badge } from "@/components/ui/badge";
import { formatDate, pluralize } from "@/lib/format";
import type { ProfileContentItem, ProfileView } from "@/server/services/profile-service";

/** Avatar, name, program and points: the top of a profile. */
export function ProfileSummary({ profile }: { profile: ProfileView }) {
  const { standing } = profile;
  const facts = [
    { label: "Points, all time", value: standing.allTime ? String(standing.allTime.points) : "0" },
    {
      label: standing.semester?.periodLabel
        ? `Rank, ${standing.semester.periodLabel}`
        : "Rank this semester",
      value: standing.semester ? `#${standing.semester.rank}` : "–",
    },
    { label: "Notes shared", value: String(standing.totals.notes) },
    { label: "Answers", value: String(standing.totals.answers) },
    { label: "Upvotes received", value: String(standing.totals.upvotesReceived) },
    { label: "Accepted answers", value: String(standing.totals.acceptedAnswers) },
  ];
  return (
    <section aria-label="Profile summary" className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <AnimalAvatar animal={profile.animal} size="2xl" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xl font-semibold break-words text-brand-ink">
            {profile.displayName}
            {profile.isViewer ? (
              <span className="font-normal text-muted-foreground"> (you)</span>
            ) : null}
          </p>
          <p className="text-sm text-muted-foreground">
            {[profile.programName ?? "Program not listed", profile.yearLabel]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="flex flex-col gap-0.5 rounded-xl border bg-card p-3 shadow-sm"
          >
            <dt className="text-xs text-muted-foreground">{fact.label}</dt>
            <dd className="text-lg font-semibold text-foreground tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ContentList({
  title,
  icon: Icon,
  items,
  empty,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  items: ProfileContentItem[];
  empty: string;
}) {
  const id = `profile-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="flex items-center gap-2 text-lg font-semibold text-foreground">
        <Icon className="size-5 text-primary-strong" aria-hidden />
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-sm">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-1 p-4">
              <p className="break-words">
                {item.hidden ? (
                  <span className="font-medium text-muted-foreground">{item.title}</span>
                ) : (
                  <Link
                    href={item.href}
                    className="font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {item.title}
                  </Link>
                )}
              </p>
              {item.excerpt ? (
                <p className="text-sm break-words text-muted-foreground">{item.excerpt}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {item.courseCode} ·{" "}
                <time dateTime={item.createdAt.toISOString()}>{formatDate(item.createdAt)}</time>
              </p>
              {item.hidden ? (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-destructive">
                  <Badge variant="outline" className="border-destructive/40 text-destructive">
                    <EyeOff aria-hidden />
                    Hidden by a moderator
                  </Badge>
                  <span>{item.hiddenReason}</span>
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Recent notes, questions and answers on a profile. */
export function ProfileContributions({ profile }: { profile: ProfileView }) {
  const who = profile.isViewer ? "You haven't" : `${profile.displayName} hasn't`;
  return (
    <div className="flex flex-col gap-8">
      <ContentList
        title="Notes"
        icon={FileText}
        items={profile.notes}
        empty={`${who} shared notes yet.`}
      />
      <ContentList
        title="Questions"
        icon={MessageCircleQuestion}
        items={profile.questions}
        empty={`${who} asked questions yet.`}
      />
      <ContentList
        title="Answers"
        icon={MessagesSquare}
        items={profile.answers}
        empty={`${who} answered questions yet.`}
      />
      <p className="text-xs text-muted-foreground">
        Showing up to {pluralize(10, "item")} of each kind, newest first.
      </p>
    </div>
  );
}
