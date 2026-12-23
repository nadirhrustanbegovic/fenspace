import { AnimalAvatar } from "@/components/brand/animal-avatar";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import type { ActivityItemView, ActivityKind } from "@/server/services/activity-service";

const VERBS: Record<ActivityKind, string> = {
  note: "shared",
  question: "asked",
  answer: "answered",
  answer_to_question: "answered your question",
  reply_to_answer: "replied to your answer on",
  answer_accepted: "accepted your answer to",
};

/** A list of activity lines; each links to the note or question. */
export function ActivityList({ items, label }: { items: ActivityItemView[]; label: string }) {
  return (
    <ul aria-label={label} className="divide-y rounded-xl border bg-card shadow-sm">
      {items.map((item) => (
        <li key={item.key} className="flex items-start gap-3 p-4">
          {item.actorAnimal ? (
            <AnimalAvatar animal={item.actorAnimal} size="md" className="mt-0.5" />
          ) : (
            <span className="mt-0.5 size-8 shrink-0 rounded-full bg-muted" aria-hidden />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-sm break-words text-foreground">
              {item.actorProfileHref ? (
                <Link
                  href={item.actorProfileHref}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {item.actorName}
                </Link>
              ) : (
                <span className="font-medium">{item.actorName}</span>
              )}{" "}
              <span className="text-muted-foreground">{VERBS[item.kind]}</span>{" "}
              <Link
                href={item.href}
                className="font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                “{item.subject}”
              </Link>
            </p>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{item.courseCode}</span>
              <span aria-hidden>·</span>
              <time dateTime={item.at.toISOString()}>{formatDate(item.at)}</time>
              {item.isNew ? <Badge className="h-5 px-1.5 text-[11px]">New</Badge> : null}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
