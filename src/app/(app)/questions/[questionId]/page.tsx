import { MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { answerAction } from "@/features/qa/actions";
import { AnswerForm } from "@/features/qa/answer-form";
import { composeAnchor } from "@/features/qa/links";
import { AnswerCard, QuestionHeader } from "@/features/qa/thread";
import { pluralize } from "@/lib/format";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Question" };

type Params = Promise<{ questionId: string }>;

async function Thread({ params }: { params: Params }) {
  const viewer = await requireViewer();
  const { questionId } = await params;
  const { qa } = await services();
  const thread = await qa.getThread(viewer, questionId);
  if (!thread) notFound();
  const { question, answers } = thread;

  return (
    <div className="flex flex-col gap-8">
      <QuestionHeader question={question} />

      <section aria-labelledby={`answers-${question.id}`} className="flex flex-col gap-4">
        <h2 id={`answers-${question.id}`} className="text-lg font-semibold text-brand-navy">
          {pluralize(question.answerCount, "answer")}
        </h2>
        {answers.length === 0 ? (
          <EmptyState
            icon={MessagesSquare}
            title="No answers yet"
            description="Know something that helps? Be the first to answer."
          />
        ) : (
          <ol className="flex flex-col gap-4">
            {answers.map((answer) => (
              <li key={answer.id}>
                <AnswerCard
                  answer={answer}
                  questionId={question.id}
                  canAccept={question.canAcceptAnswers}
                />
              </li>
            ))}
          </ol>
        )}
      </section>

      {question.canAnswer ? (
        <section
          id={composeAnchor(question.id)}
          aria-labelledby={`compose-title-${question.id}`}
          className="scroll-mt-20 rounded-xl border bg-card p-5 shadow-sm"
        >
          <h2
            id={`compose-title-${question.id}`}
            className="mb-4 text-lg font-semibold text-brand-navy"
          >
            {answers.length === 0 ? "Answer this question" : "Add your answer"}
          </h2>
          <AnswerForm
            action={answerAction.bind(null, question.id)}
            semesters={question.kind === "faq" ? thread.semesterOptions : undefined}
          />
        </section>
      ) : null}
    </div>
  );
}

export default function QuestionPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Suspense
        fallback={
          <div className="flex flex-col gap-4" aria-hidden="true">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        }
      >
        <Thread params={params} />
      </Suspense>
    </div>
  );
}
