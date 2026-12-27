// Which posts a student has reported and that a moderator hasn't handled yet. The post pages
// use it to show "Reported" instead of the Report button (D-51). Kept apart from moderation.ts
// so the note and Q&A modules can use it without importing the whole moderation module.

import type { Db } from "./database.ts";

/** "note:12", the key of one post in lists and lookups. */
export function contentKey(type: string, id: number): string {
  return `${type}:${id}`;
}

/** The posts the student has an open report on, keyed "type:id". */
export function openReportKeysOf(db: Db, reporterId: number): Record<string, boolean> {
  const rows = db
    .prepare("SELECT target_type, target_id FROM reports WHERE reporter_id = ? AND status = 'open'")
    .all(reporterId) as { target_type: string; target_id: number }[];
  const keys: Record<string, boolean> = {};
  rows.forEach((row) => {
    keys[contentKey(row.target_type, row.target_id)] = true;
  });
  return keys;
}
