import { ArrowRight, ListChecks, MessageCirclePlus } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { Badge } from "@/components/ui/badge";
import { pluralize } from "@/lib/format";
import type { FaqItemView } from "@/server/services/qa-service";
import { createFaqAction } from "./actions";
import { AnswerContent } from "./answer-content";
import { FaqCreateForm } from "./faq-create-form";
import { composeAnchor, questionHref } from "./links";

function FaqItem({ item }: { item: FaqItemView }) {
  const [top, ...others] = item.answers;
  const headingId = `faq-${item.id}-title`;
  const answerLink = `${questionHref(item.id)}#${composeAnchor(item.id)}`;

  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm"
    >
      <header className="flex flex-col gap-1">
        <h3 id={headingId} className="text-lg font-semibold text-brand-ink">
          <Link href={questionHref(item.id)} className="underline-offset-4 hover:underline">
            {item.title}
          </Link>
        </h3>
        {item.body ? <p className="text-sm text-muted-foreground">{item.body}</p> : null}
        {item.askedByName ? (
          <p className="text-xs text-muted-foreground">
            Asked by {item.askedByName} in the discussion, added to the FAQ by moderators
          </p>
        ) : null}
      </header>

      {top ? (
        <div className="rounded-lg border bg-background/60 p-4">
          <AnswerContent answer={top} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          No answers yet. Be the first to share what you know.
        </p>
      )}

      {others.length > 0 ? (
        <details className="group">
          <summary className="cursor-pointer text-sm font-medium text-primary-strong underline-offset-4 hover:underline">
            Show {pluralize(others.length, "more answer")}
          </summary>
          <ol className="mt-3 flex flex-col gap-3">
            {others.map((answer) => (
              <li key={answer.id} className="rounded-lg border p-4">
                <AnswerContent answer={answer} />
              </li>
            ))}
          </ol>
        </details>
      ) : null}

      <div className="flex flex-wrap gap-4 text-sm font-medium">
        <Link
          href={answerLink}
          className="inline-flex items-center gap-1 text-primary-strong underline-offset-4 hover:underline"
        >
          <MessageCirclePlus className="size-4" aria-hidden />
          {top ? "Add another answer" : "Answer this question"}
          <span className="sr-only">: {item.title}</span>
        </Link>
        {item.answers.length > 0 ? (
          <Link
            href={questionHref(item.id)}
            className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Replies and details
            <span className="sr-only">: {item.title}</span>
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : null}
      </div>
    </article>
  );
}

export function FaqTab({
  items,
  courseId,
  canManage,
}: {
  items: FaqItemView[];
  courseId: string;
  canManage: boolean;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-brand-ink">Frequently asked questions</h2>
        <Badge variant="secondary">Curated by moderators</Badge>
      </div>
      <p className="-mt-3 text-sm text-muted-foreground">
        Answers come from students. The most upvoted answer is shown first; each answer says when
        its author took the course.
      </p>
      {canManage ? <FaqCreateForm action={createFaqAction.bind(null, courseId)} /> : null}
      {items.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No FAQ for this course yet"
          description="Moderators add recurring questions here. Meanwhile, ask in the discussion."
        />
      ) : (
        <ol className="flex flex-col gap-4">
          {items.map((item) => (
            <li key={item.id}>
              <FaqItem item={item} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
