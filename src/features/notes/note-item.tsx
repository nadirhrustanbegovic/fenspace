import { Download, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { NoteView } from "@/server/services/notes-service";
import { NoteMeta } from "./note-meta";
import { NoteOwnerActions } from "./note-owner-actions";
import { SafetyActions } from "@/features/moderation/safety-actions";
import { VoteButton } from "@/features/voting/vote-button";

/** One submission in a week's list. */
export function NoteItem({ note, rank }: { note: NoteView; rank?: number }) {
  const headingId = `note-${note.id}-title`;
  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-start"
    >
      <div className="order-2 sm:order-1">
        <VoteButton
          targetType="note"
          targetId={note.id}
          subject={`“${note.title}”`}
          voteCount={note.voteCount}
          voted={note.viewerHasVoted}
          canVote={note.canVote}
          isOwn={note.isOwn}
        />
      </div>
      <div className="order-1 flex min-w-0 flex-1 flex-col gap-1.5 sm:order-2">
        <div className="flex flex-wrap items-center gap-2">
          {rank === 1 ? <Badge>Top note</Badge> : null}
          {note.isOwn ? <Badge variant="secondary">Your note</Badge> : null}
        </div>
        <h3 id={headingId} className="font-semibold break-words text-foreground">
          {note.title}
        </h3>
        {note.description ? (
          <p className="text-sm break-words whitespace-pre-line text-muted-foreground">
            {note.description}
          </p>
        ) : null}
        <NoteMeta note={note} />
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <a href={note.previewUrl} target="_blank" rel="noopener">
              <Eye data-icon="inline-start" aria-hidden />
              Preview
              <span className="sr-only"> “{note.title}” (opens in a new tab)</span>
            </a>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <a href={note.downloadUrl} download={note.fileName}>
              <Download data-icon="inline-start" aria-hidden />
              Download
              <span className="sr-only"> “{note.title}”</span>
            </a>
          </Button>
          {note.isOwn ? (
            <NoteOwnerActions noteId={note.id} title={note.title} description={note.description} />
          ) : (
            <SafetyActions
              targetType="note"
              targetId={note.id}
              subject={`“${note.title}”`}
              canReport={note.canReport}
              viewerReported={note.viewerReported}
              canModerate={note.canModerate}
            />
          )}
        </div>
      </div>
    </article>
  );
}
