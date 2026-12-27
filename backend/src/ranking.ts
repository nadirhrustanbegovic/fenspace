// The order of notes, answers and discussion questions. The same items always come out in
// the same order, so the "top" one never flips between page loads.

export type Rankable = {
  id: number;
  voteCount: number;
  /** ISO 8601 text, which sorts correctly as text. */
  createdAt: string;
};

/** Most votes first; ties go to the newer item, then the lower ID. */
export function compareByVotes(a: Rankable, b: Rankable): number {
  return b.voteCount - a.voteCount || compareByNewest(a, b);
}

/** Newest first; ties go to the lower ID. */
export function compareByNewest(a: Rankable, b: Rankable): number {
  return b.createdAt.localeCompare(a.createdAt) || a.id - b.id;
}
