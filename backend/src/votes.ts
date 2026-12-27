// Upvotes. Each kind of content has its own table from the team's database (note_likes,
// question_likes, answer_likes, reply_likes), with one row per student and item.
//
// "One vote per student" is checked before inserting (D-44). That is safe because
// better-sqlite3 runs one statement at a time, so two requests can't both pass the check.
// Vote totals are always counted here, never taken from the browser.

import type { Db } from "./database.ts";

export type VoteTarget = "note" | "question" | "answer" | "reply";

// Fixed names only: table and column names can't be "?" placeholders.
const TABLES: Record<VoteTarget, { table: string; column: string }> = {
  note: { table: "note_likes", column: "note_id" },
  question: { table: "question_likes", column: "question_id" },
  answer: { table: "answer_likes", column: "answer_id" },
  reply: { table: "reply_likes", column: "reply_id" },
};

/** The students who upvoted the item. */
export function votersOf(db: Db, target: VoteTarget, targetId: number): number[] {
  const { table, column } = TABLES[target];
  const rows = db.prepare(`SELECT student_id FROM ${table} WHERE ${column} = ?`).all(targetId) as {
    student_id: number;
  }[];
  return rows.map((row) => row.student_id);
}

/** Turns the student's vote on or off. Doing the same twice changes nothing. */
export function setVote(
  db: Db,
  target: VoteTarget,
  targetId: number,
  studentId: number,
  on: boolean,
  now: Date,
): void {
  const { table, column } = TABLES[target];
  if (!on) {
    db.prepare(`DELETE FROM ${table} WHERE ${column} = ? AND student_id = ?`).run(
      targetId,
      studentId,
    );
    return;
  }
  const existing = db
    .prepare(`SELECT like_id FROM ${table} WHERE ${column} = ? AND student_id = ?`)
    .get(targetId, studentId);
  if (existing === undefined) {
    db.prepare(`INSERT INTO ${table} (${column}, student_id, created_at) VALUES (?, ?, ?)`).run(
      targetId,
      studentId,
      now.toISOString(),
    );
  }
}
