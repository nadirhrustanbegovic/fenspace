import { Trophy } from "lucide-react";
import Link from "next/link";
import { AnimalAvatar } from "@/components/brand/animal-avatar";
import { EmptyState } from "@/components/feedback/empty-state";
import { CONTRIBUTION_POINTS, type LeaderboardPeriod } from "@/domain/contributors";
import { profileHref } from "@/domain/profiles";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ContributorView, LeaderboardView } from "@/server/services/contributor-service";

const PERIOD_LINKS: { period: LeaderboardPeriod; label: string; href: string }[] = [
  { period: "semester", label: "This semester", href: "/contributors" },
  { period: "all", label: "All time", href: "/contributors?period=all" },
];

/** "This semester | All time" switch, styled like the other segmented switches. */
export function PeriodSwitch({ period }: { period: LeaderboardPeriod }) {
  return (
    <nav aria-label="Time period">
      <ul className="inline-flex rounded-lg bg-muted p-1">
        {PERIOD_LINKS.map((item) => (
          <li key={item.period}>
            <Link
              href={item.href}
              aria-current={item.period === period ? "true" : undefined}
              scroll={false}
              className={cn(
                "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:text-foreground",
                item.period === period && "bg-card text-brand-ink shadow-sm",
              )}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Keeps a separator on the line of the item before it when the text wraps. */
const SEPARATOR = "\u00a0· ";

/** "12 notes · 30 answers · 41 upvotes", non-zero parts only; a count stays with its word. */
function breakdown(entry: ContributorView): string {
  const parts: [number, string, string?][] = [
    [entry.notes, "note"],
    [entry.answers, "answer"],
    [entry.questions, "question"],
    [entry.replies, "reply", "replies"],
    [entry.upvotesReceived, "upvote"],
    [entry.acceptedAnswers, "accepted answer"],
  ];
  return parts
    .filter(([count]) => count > 0)
    .map(([count, singular, plural]) => pluralize(count, singular, plural).replace(" ", "\u00a0"))
    .join(SEPARATOR);
}

function Points({ points, className }: { points: number; className?: string }) {
  return (
    <p className={cn("font-semibold text-brand-ink tabular-nums", className)}>
      {points}
      <span className="ml-1 text-sm font-normal text-muted-foreground">
        {points === 1 ? "point" : "points"}
      </span>
    </p>
  );
}

const PODIUM_STYLE: Record<1 | 2 | 3, { card: string; badge: string; avatar: "xl" | "2xl" }> = {
  1: {
    card: "border-primary-strong/40 ring-2 ring-primary sm:order-2 sm:pb-8",
    badge: "bg-primary text-primary-foreground",
    avatar: "2xl",
  },
  2: { card: "sm:order-1", badge: "bg-secondary text-secondary-foreground", avatar: "xl" },
  3: { card: "sm:order-3", badge: "bg-secondary text-secondary-foreground", avatar: "xl" },
};

/** The contributor's name, linking to their profile. */
function Name({ entry }: { entry: ContributorView }) {
  return (
    <>
      {entry.profileId ? (
        <Link href={profileHref(entry.profileId)} className="underline-offset-4 hover:underline">
          {entry.displayName}
        </Link>
      ) : (
        entry.displayName
      )}
      {entry.isViewer ? <span className="text-muted-foreground"> (you)</span> : null}
    </>
  );
}

/** The top three. In the HTML they come in rank order; wide screens show #2 · #1 · #3. */
function Podium({ entries }: { entries: ContributorView[] }) {
  return (
    <ol aria-label="Top three" className="grid items-end gap-4 pt-6 sm:grid-cols-3">
      {entries.map((entry) => {
        const style = PODIUM_STYLE[entry.rank as 1 | 2 | 3];
        return (
          <li
            key={entry.rank}
            data-points={entry.points}
            aria-label={`Number ${entry.rank}: ${entry.displayName}`}
            className={cn(
              "flex flex-col items-center gap-2 rounded-2xl border bg-card px-4 pt-6 pb-5 text-center shadow-sm",
              style.card,
              entry.isViewer && "bg-accent",
            )}
          >
            <span
              className={cn(
                "flex size-9 items-center justify-center rounded-full text-base font-bold",
                style.badge,
              )}
            >
              {entry.rank === 1 ? <Trophy className="size-4" aria-hidden /> : null}
              <span className={entry.rank === 1 ? "sr-only" : undefined}>#{entry.rank}</span>
            </span>
            <AnimalAvatar animal={entry.animal} size={style.avatar} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="truncate text-lg font-semibold text-foreground">
                <Name entry={entry} />
              </p>
              {entry.programName ? (
                <p className="truncate text-sm text-muted-foreground">{entry.programName}</p>
              ) : null}
            </div>
            <Points points={entry.points} className="text-2xl" />
            <p className="text-xs text-muted-foreground">{breakdown(entry)}</p>
          </li>
        );
      })}
    </ol>
  );
}

/** Everyone from #4 down. */
function RankList({ entries }: { entries: ContributorView[] }) {
  return (
    <ol
      start={entries[0]?.rank}
      aria-label="Other contributors"
      className="divide-y rounded-xl border bg-card shadow-sm"
    >
      {entries.map((entry) => (
        <li
          key={entry.rank}
          data-points={entry.points}
          className={cn(
            "flex items-center gap-3 px-4 py-3 sm:gap-4",
            entry.isViewer && "bg-accent",
          )}
        >
          <span className="w-8 shrink-0 text-right font-semibold text-muted-foreground tabular-nums">
            {entry.rank}
          </span>
          <AnimalAvatar animal={entry.animal} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="truncate font-medium text-foreground">
              <Name entry={entry} />
            </p>
            <p className="text-xs text-pretty text-muted-foreground">
              {[entry.programName, breakdown(entry)].filter(Boolean).join(SEPARATOR)}
            </p>
          </div>
          <Points points={entry.points} className="shrink-0 text-right" />
        </li>
      ))}
    </ol>
  );
}

function ViewerSummary({ board }: { board: LeaderboardView }) {
  const own = board.viewerEntry;
  return (
    <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm">
      {own ? (
        <>
          You&apos;re{" "}
          <span className="font-semibold text-foreground">
            #{own.rank} of {board.contributorCount}
          </span>{" "}
          with{" "}
          <span className="font-semibold text-foreground">{pluralize(own.points, "point")}</span>.
        </>
      ) : (
        <>
          You don&apos;t have any points{board.period === "semester" ? " this semester" : ""} yet.
          Share a note or answer a question to join the list.
        </>
      )}
    </p>
  );
}

function PointsHelp() {
  const rows: [string, number][] = [
    ["Note uploaded", CONTRIBUTION_POINTS.note],
    ["Answer posted", CONTRIBUTION_POINTS.answer],
    ["Question asked", CONTRIBUTION_POINTS.question],
    ["Reply posted", CONTRIBUTION_POINTS.reply],
    ["Upvote received", CONTRIBUTION_POINTS.upvote],
    ["Answer accepted by the asker", CONTRIBUTION_POINTS.acceptedAnswer],
  ];
  return (
    <details className="rounded-xl border bg-card px-4 py-3 text-sm shadow-sm">
      <summary className="cursor-pointer font-medium text-primary-strong">How points work</summary>
      <table className="mt-3 w-full max-w-sm">
        <tbody>
          {rows.map(([label, points]) => (
            <tr key={label} className="border-b last:border-0">
              <td className="py-1.5 text-muted-foreground">{label}</td>
              <td className="py-1.5 text-right font-medium text-foreground tabular-nums">
                {pluralize(points, "point")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-muted-foreground">
        Only visible content counts: removed posts drop out. On a tie, whoever reached the score
        first ranks higher. The list updates about once a minute.
      </p>
    </details>
  );
}

export function Leaderboard({ board }: { board: LeaderboardView }) {
  if (board.entries.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title={
          board.period === "semester"
            ? "No contributions this semester yet"
            : "No contributions yet"
        }
        description="Share a note or answer a question, and you could be the first name here."
        action={
          <Link
            href="/courses"
            className="text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
          >
            Browse courses
          </Link>
        }
      />
    );
  }

  const podium = board.entries.slice(0, 3);
  const rest = board.entries.slice(3);
  return (
    <div className="flex flex-col gap-6">
      <ViewerSummary board={board} />
      <Podium entries={podium} />
      {rest.length > 0 ? <RankList entries={rest} /> : null}
      <PointsHelp />
    </div>
  );
}
