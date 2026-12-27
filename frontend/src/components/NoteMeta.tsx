import { formatDate, formatFileSize } from "../format.ts";
import type { NoteView } from "../types.ts";
import PersonName from "./PersonName.tsx";
import styles from "./NoteMeta.module.css";

/** "by Lena Sample · 23 Dec 2026 · PDF · 1.2 MB", the name linking to the profile. */
export default function NoteMeta({ note }: { note: NoteView }) {
  return (
    <p className={styles.meta}>
      by <PersonName name={note.authorName} profileId={note.authorProfileId} /> ·{" "}
      <time dateTime={note.createdAt}>{formatDate(note.createdAt)}</time> · PDF ·{" "}
      {formatFileSize(note.sizeBytes)}
    </p>
  );
}
