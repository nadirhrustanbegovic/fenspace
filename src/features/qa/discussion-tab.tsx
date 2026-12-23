import { AnimalAvatar } from "@/components/brand/animal-avatar";
import { ArrowBigUp, CircleCheckBig, MessageSquare, MessagesSquare, PenLine } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DiscussionSort } from "@/domain/qa";
import { formatDate, pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DiscussionPage } from "@/server/services/qa-service";
import { askHref, qaHref, questionHref } from "./links";

const SORTS: { id: DiscussionSort; label: string }[] = [
  { id: "latest", label: "Latest" },
  { id: "popular", label: "Popular" },
  { id: "unanswered", label: "Unanswered" },
];

const EMPTY: Record<DiscussionSort, { title: string; description: string }> = {
  latest: {
    title: "No questions yet",
    description: "Start the conversation: ask the first question about this course.",
  },
  popular: {
    title: "No questions yet",
    description: "Start the conversation: ask the first question about this course.",
  },
  unanswered: {
    title: "Every question has an answer",
    description: "Nice work, everyone. Check the latest questions or ask your own.",
  },
};

export function DiscussionTab({
  discussion,
  sort,
  courseId,
  offeringId,
}: {
  discussion: DiscussionPage;
  sort: DiscussionSort;
  courseId: string;
  offeringId: string | null;
}) {
  const link = (options: { sort?: DiscussionSort; page?: number }) =>
    qaHref(courseId, {
      offeringId,
      tab: "discussion",
      sort: options.sort ?? sort,
      page: options.page,
    });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Filter questions">
          <ul className="inline-flex rounded-lg bg-muted p-1">
            {SORTS.map((item) => (
              <li key={item.id}>
                <Link
                  href={link({ sort: item.id, page: 1 })}
                  aria-current={sort === item.id ? "true" : undefined}
                  scroll={false}
                  className={cn(
                    "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:text-foreground",
                    sort === item.id && "bg-card text-brand-ink shadow-sm",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Button asChild>
          <Link href={askHref(courseId, offeringId)}>
            <PenLine data-icon="inline-start" aria-hidden />
            Ask a question
          </Link>
        </Button>
      </div>

      {discussion.items.length === 0 ? (
        <EmptyState
          icon={MessagesSquare}
          title={EMPTY[sort].title}
          description={EMPTY[sort].description}
        />
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Questions">
          {discussion.items.map((item) => (
            <li key={item.id}>
              <article
                aria-labelledby={`question-${item.id}-title`}
                className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-row"
              >
                <dl className="flex shrink-0 gap-4 text-sm text-muted-foreground sm:w-24 sm:flex-col sm:gap-1">
                  <div className="flex items-center gap-1">
                    <dt className="sr-only">Votes</dt>
                    <ArrowBigUp className="size-4" aria-hidden />
                    <dd>{item.voteCount}</dd>
                  </div>
                  <div
                    className={cn(
                      "flex items-center gap-1",
                      item.answerCount === 0 && "text-warning",
                    )}
                  >
                    <dt className="sr-only">Answers</dt>
                    <MessageSquare className="size-4" aria-hidden />
                    <dd>{pluralize(item.answerCount, "answer")}</dd>
                  </div>
                </dl>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h3
                    id={`question-${item.id}-title`}
                    className="font-semibold break-words text-foreground"
                  >
                    <Link
                      href={questionHref(item.id)}
                      className="underline-offset-4 hover:underline"
                    >
                      {item.title}
                    </Link>
                  </h3>
                  {item.excerpt ? (
                    <p className="text-sm break-words text-muted-foreground">{item.excerpt}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {item.resolved ? (
                      <Badge className="bg-success text-success-foreground">
                        <CircleCheckBig aria-hidden />
                        Resolved
                      </Badge>
                    ) : null}
                    <span>
                      {item.authorAnimal ? (
                        <AnimalAvatar
                          animal={item.authorAnimal}
                          size="xs"
                          className="mr-1.5 inline-flex align-middle"
                        />
                      ) : null}
                      {item.authorName} ·{" "}
                      <time dateTime={item.createdAt.toISOString()}>
                        {formatDate(item.createdAt)}
                      </time>
                      {item.periodLabel ? ` · ${item.periodLabel}` : ""}
                    </span>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ol>
      )}

      {discussion.pageCount > 1 ? (
        <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm">
          {discussion.page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={link({ page: discussion.page - 1 })}>Previous</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {discussion.page} of {discussion.pageCount}
          </span>
          {discussion.page < discussion.pageCount ? (
            <Button asChild variant="outline" size="sm">
              <Link href={link({ page: discussion.page + 1 })}>Next</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
