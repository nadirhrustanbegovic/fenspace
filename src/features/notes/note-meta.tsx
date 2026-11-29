import { formatFileSize } from "@/domain/files";
import { formatDate } from "@/lib/format";
import type { NoteView } from "@/server/services/notes-service";

export function NoteMeta({ note }: { note: NoteView }) {
  return (
    <p className="text-xs text-muted-foreground">
      by <span className="font-medium text-foreground">{note.authorName}</span> ·{" "}
      <time dateTime={note.createdAt.toISOString()}>{formatDate(note.createdAt)}</time> · PDF ·{" "}
      {formatFileSize(note.sizeBytes)}
    </p>
  );
}
