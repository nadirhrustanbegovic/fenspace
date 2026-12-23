import { CircleCheckBig, ListPlus, Lock, Undo2 } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ANSWER_BODY_MAX_LENGTH,
  FAQ_BODY_MAX_LENGTH,
  QUESTION_BODY_MAX_LENGTH,
  QUESTION_TITLE_MAX_LENGTH,
  REPLY_BODY_MAX_LENGTH,
} from "@/domain/qa";
import { ModerateButton } from "@/features/moderation/moderate-button";
import { SafetyActions } from "@/features/moderation/safety-actions";
import { AuthorName } from "@/features/people/author-name";
import { VoteButton } from "@/features/voting/vote-button";
import { formatDate } from "@/lib/format";
import type { AnswerView, QuestionView, ReplyView } from "@/server/services/qa-service";
import {
  acceptAnswerAction,
  editAnswerAction,
  editQuestionAction,
  editReplyAction,
  promoteToFaqAction,
  removeAnswerAction,
  removeQuestionAction,
  removeReplyAction,
  replyAction,
} from "./actions";
import { AnswerContent } from "./answer-content";
import { EditContentDialog } from "./edit-content-dialog";
import { qaHref } from "./links";
import { RemoveContentButton } from "./remove-content-button";
import { ReplyForm } from "./reply-form";

export function QuestionHeader({ question }: { question: QuestionView }) {
  const isFaq = question.kind === "faq";
  const backTab = isFaq ? "faq" : "discussion";

  return (
    <header className="flex flex-col gap-4">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link
              href="/courses"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Courses
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link
              href={qaHref(question.course.id)}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              {question.course.code}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link
              href={qaHref(question.course.id, { tab: backTab })}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              {isFaq ? "FAQ" : "Discussion"}
            </Link>
          </li>
        </ol>
      </nav>

      <div className="flex flex-wrap gap-2">
        {isFaq ? <Badge variant="secondary">FAQ</Badge> : null}
        {question.resolved ? (
          <Badge className="bg-success text-success-foreground">
            <CircleCheckBig aria-hidden />
            Resolved
          </Badge>
        ) : null}
        {question.periodLabel ? <Badge variant="outline">{question.periodLabel}</Badge> : null}
        {question.locked ? (
          <Badge variant="outline">
            <Lock aria-hidden />
            Locked
          </Badge>
        ) : null}
      </div>

      <h1 className="text-2xl font-semibold tracking-tight text-balance break-words text-brand-ink sm:text-3xl">
        {question.title}
      </h1>
      {question.body ? (
        <p className="break-words whitespace-pre-line text-foreground">{question.body}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {!isFaq ? (
          <VoteButton
            targetType="question"
            targetId={question.id}
            subject="this question"
            voteCount={question.voteCount}
            voted={question.viewerHasVoted}
            canVote={question.canVote}
            isOwn={question.isOwn}
          />
        ) : null}
        <p className="text-xs text-muted-foreground">
          {isFaq && !question.promotedFromDiscussion ? "Added by moderators" : "Asked by "}
          {!isFaq || question.promotedFromDiscussion ? (
            <AuthorName
              name={question.authorName}
              animal={question.authorAnimal}
              profileId={question.authorProfileId}
            />
          ) : null}{" "}
          ·{" "}
          <time dateTime={question.createdAt.toISOString()}>{formatDate(question.createdAt)}</time>
          {question.promotedFromDiscussion ? " · added to the FAQ by moderators" : ""}
          {question.edited ? " · edited" : ""}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {question.canEdit ? (
            <EditContentDialog
              dialogTitle={isFaq ? "Edit FAQ question" : "Edit your question"}
              title={{
                label: "Question",
                defaultValue: question.title,
                maxLength: QUESTION_TITLE_MAX_LENGTH,
              }}
              body={{
                label: isFaq ? "Clarification (optional)" : "Details (optional)",
                defaultValue: question.body ?? "",
                maxLength: isFaq ? FAQ_BODY_MAX_LENGTH : QUESTION_BODY_MAX_LENGTH,
              }}
              action={editQuestionAction.bind(null, question.id)}
            />
          ) : null}
          {question.canRemove ? (
            <RemoveContentButton
              action={removeQuestionAction.bind(null, question.id)}
              confirmTitle="Remove your question?"
              confirmDescription="The question and its answers will no longer be shown. This can't be undone."
              confirmLabel="Remove question"
            />
          ) : null}
          {question.canPromote ? (
            <form action={promoteToFaqAction.bind(null, question.id)}>
              <Button type="submit" size="sm" variant="ghost">
                <ListPlus data-icon="inline-start" aria-hidden />
                Add to FAQ
              </Button>
            </form>
          ) : null}
          {question.canModerate ? (
            <ModerateButton
              kind={question.locked ? "unlock" : "lock"}
              targetType="question"
              targetId={question.id}
              subject="this discussion"
            />
          ) : null}
          <SafetyActions
            targetType="question"
            targetId={question.id}
            subject="this question"
            canReport={question.canReport}
            viewerReported={question.viewerReported}
            canModerate={question.canModerate}
          />
        </div>
      </div>
      {question.locked ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border bg-muted px-3 py-2 text-sm text-muted-foreground"
        >
          <Lock className="size-4 shrink-0" aria-hidden />A moderator locked this discussion. You
          can still read and vote, but not answer or reply.
        </p>
      ) : null}
    </header>
  );
}

function ReplyItem({ reply }: { reply: ReplyView }) {
  return (
    <li className="flex flex-col gap-1.5 border-l-2 border-border py-1 pl-4">
      <p className="text-sm break-words whitespace-pre-line">{reply.body}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <VoteButton
          targetType="reply"
          targetId={reply.id}
          subject={`reply by ${reply.authorName}`}
          voteCount={reply.voteCount}
          voted={reply.viewerHasVoted}
          canVote={reply.canVote}
          isOwn={reply.isOwn}
        />
        <p className="text-xs text-muted-foreground">
          <AuthorName
            name={reply.authorName}
            animal={reply.authorAnimal}
            profileId={reply.authorProfileId}
          />{" "}
          · <time dateTime={reply.createdAt.toISOString()}>{formatDate(reply.createdAt)}</time>
          {reply.edited ? " · edited" : ""}
        </p>
        {reply.isOwn ? (
          <span className="flex items-center gap-1">
            <EditContentDialog
              dialogTitle="Edit your reply"
              body={{
                label: "Reply",
                defaultValue: reply.body,
                maxLength: REPLY_BODY_MAX_LENGTH,
                rows: 3,
              }}
              action={editReplyAction.bind(null, reply.id)}
            />
            <RemoveContentButton
              action={removeReplyAction.bind(null, reply.id)}
              confirmTitle="Remove your reply?"
              confirmDescription="This can't be undone."
              confirmLabel="Remove reply"
            />
          </span>
        ) : (
          <SafetyActions
            targetType="reply"
            targetId={reply.id}
            subject={`reply by ${reply.authorName}`}
            canReport={reply.canReport}
            viewerReported={reply.viewerReported}
            canModerate={reply.canModerate}
          />
        )}
      </div>
    </li>
  );
}

export function AnswerCard({
  answer,
  questionId,
  canAccept,
}: {
  answer: AnswerView;
  questionId: string;
  canAccept: boolean;
}) {
  return (
    <article
      id={`answer-${answer.id}`}
      aria-label={answer.removed ? "Removed answer" : `Answer by ${answer.authorName}`}
      className={
        answer.isAccepted
          ? "flex scroll-mt-20 flex-col gap-4 rounded-xl border-2 border-success/40 bg-card p-5 shadow-sm"
          : "flex scroll-mt-20 flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm"
      }
    >
      <AnswerContent answer={answer} />

      {!answer.removed && (canAccept || answer.isOwn || answer.canReport || answer.canModerate) ? (
        <div className="flex flex-wrap items-center gap-1">
          {canAccept ? (
            <form
              action={acceptAnswerAction.bind(
                null,
                questionId,
                answer.isAccepted ? null : answer.id,
              )}
            >
              <Button type="submit" size="sm" variant={answer.isAccepted ? "ghost" : "outline"}>
                {answer.isAccepted ? (
                  <>
                    <Undo2 data-icon="inline-start" aria-hidden />
                    Unmark accepted
                  </>
                ) : (
                  <>
                    <CircleCheckBig data-icon="inline-start" aria-hidden />
                    Mark as accepted
                    <span className="sr-only"> (answer by {answer.authorName})</span>
                  </>
                )}
              </Button>
            </form>
          ) : null}
          {answer.isOwn ? (
            <>
              <EditContentDialog
                dialogTitle="Edit your answer"
                body={{
                  label: "Answer",
                  defaultValue: answer.body ?? "",
                  maxLength: ANSWER_BODY_MAX_LENGTH,
                  rows: 6,
                }}
                action={editAnswerAction.bind(null, answer.id)}
              />
              <RemoveContentButton
                action={removeAnswerAction.bind(null, answer.id)}
                confirmTitle="Remove your answer?"
                confirmDescription="Replies to it stay visible under a placeholder. This can't be undone."
                confirmLabel="Remove answer"
              />
            </>
          ) : (
            <SafetyActions
              targetType="answer"
              targetId={answer.id}
              subject={`answer by ${answer.authorName ?? "a student"}`}
              canReport={answer.canReport}
              viewerReported={answer.viewerReported}
              canModerate={answer.canModerate}
            />
          )}
        </div>
      ) : null}

      {answer.replies.length > 0 || answer.canReply ? (
        <div className="flex flex-col gap-3 border-t pt-3">
          {answer.replies.length > 0 ? (
            <ul
              className="flex flex-col gap-2"
              aria-label={`Replies to ${answer.authorName ?? "a removed answer"}`}
            >
              {answer.replies.map((reply) => (
                <ReplyItem key={reply.id} reply={reply} />
              ))}
            </ul>
          ) : null}
          {answer.canReply ? (
            <ReplyForm
              action={replyAction.bind(null, answer.id)}
              answerAuthor={answer.authorName ?? "this answer"}
            />
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
