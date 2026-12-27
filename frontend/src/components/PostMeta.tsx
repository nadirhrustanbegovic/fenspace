import { formatDate } from "../format.ts";
import PersonName from "./PersonName.tsx";
import styles from "./PostMeta.module.css";

/**
 * "by Lena Sample · 23 Dec 2026 · edited · Fall 2026/27", the name with its avatar and a link to
 * the profile. Without an author (FAQ entries from the moderators) it starts with the date.
 */
export default function PostMeta({
  authorName,
  authorProfileId = null,
  createdAt,
  edited = false,
  periodLabel = null,
  byWord = "by",
}: {
  authorName: string | null;
  authorProfileId?: string | null;
  createdAt: string;
  edited?: boolean;
  periodLabel?: string | null;
  byWord?: string;
}) {
  return (
    <p className={styles.meta}>
      {authorName !== null ? (
        <>
          {byWord} <PersonName name={authorName} profileId={authorProfileId} /> ·{" "}
        </>
      ) : (
        "Added "
      )}
      <time dateTime={createdAt}>{formatDate(createdAt)}</time>
      {edited ? " · edited" : ""}
      {periodLabel !== null ? ` · ${periodLabel}` : ""}
    </p>
  );
}
