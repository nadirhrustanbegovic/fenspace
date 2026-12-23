import { CircleCheckBig, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AuthorName } from "@/features/people/author-name";
import { VoteButton } from "@/features/voting/vote-button";
import { formatDate } from "@/lib/format";
import type { AnswerView } from "@/server/services/qa-service";

/** Body, badges, attribution and vote of an answer; shared by the FAQ list and threads. */
export function AnswerContent({ answer }: { answer: AnswerView }) {
  if (answer.removed) {
    return (
      <p className="text-sm text-muted-foreground italic">This answer was removed by its author.</p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {answer.isAccepted || answer.isTopVoted || answer.isOwn ? (
        <div className="flex flex-wrap gap-2">
          {answer.isAccepted ? (
            <Badge className="bg-success text-success-foreground">
              <CircleCheckBig aria-hidden />
              Accepted answer
            </Badge>
          ) : null}
          {answer.isTopVoted ? (
            <Badge variant="secondary">
              <Trophy aria-hidden />
              Top voted
            </Badge>
          ) : null}
          {answer.isOwn ? <Badge variant="outline">Your answer</Badge> : null}
        </div>
      ) : null}
      <p className="text-sm break-words whitespace-pre-line text-foreground">{answer.body}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <VoteButton
          targetType="answer"
          targetId={answer.id}
          subject={`answer by ${answer.authorName ?? "a student"}`}
          voteCount={answer.voteCount}
          voted={answer.viewerHasVoted}
          canVote={answer.canVote}
          isOwn={answer.isOwn}
        />
        <p className="text-xs text-muted-foreground">
          by{" "}
          <AuthorName
            name={answer.authorName ?? "a student"}
            animal={answer.authorAnimal}
            profileId={answer.authorProfileId}
          />{" "}
          · <time dateTime={answer.createdAt.toISOString()}>{formatDate(answer.createdAt)}</time>
          {answer.periodLabel ? ` · took the course in ${answer.periodLabel}` : ""}
          {answer.edited ? " · edited" : ""}
        </p>
      </div>
    </div>
  );
}
