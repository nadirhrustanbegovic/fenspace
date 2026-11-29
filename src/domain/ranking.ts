export interface Rankable {
  id: string;
  voteCount: number;
  createdAt: Date;
}

export const SORT_ORDERS = ["top", "new"] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export function parseSortOrder(value: unknown): SortOrder {
  return value === "new" ? "new" : "top";
}

function compareIds(a: Rankable, b: Rankable): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Most votes first; ties go to the newest submission, then the stable ID (deterministic). */
export function compareByVotes(a: Rankable, b: Rankable): number {
  return (
    b.voteCount - a.voteCount || b.createdAt.getTime() - a.createdAt.getTime() || compareIds(a, b)
  );
}

export function compareByNewest(a: Rankable, b: Rankable): number {
  return b.createdAt.getTime() - a.createdAt.getTime() || compareIds(a, b);
}

export function sortItems<T extends Rankable>(items: readonly T[], order: SortOrder): T[] {
  return [...items].sort(order === "new" ? compareByNewest : compareByVotes);
}
