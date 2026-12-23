import { formatFileSize } from "@/domain/files";
import { AuthorName } from "@/features/people/author-name";
import { formatDate } from "@/lib/format";
import type { NoteView } from "@/server/services/notes-service";

export function NoteMeta({ note }: { note: NoteView }) {
  return (
    <p className="text-xs text-muted-foreground">
      by{" "}
      <AuthorName
        name={note.authorName}
        animal={note.authorAnimal}
        profileId={note.authorProfileId}
      />{" "}
      · <time dateTime={note.createdAt.toISOString()}>{formatDate(note.createdAt)}</time> · PDF ·{" "}
      {formatFileSize(note.sizeBytes)}
    </p>
  );
}
