import type { ContributionTotals, TimeRange } from "@/domain/contributors";

/** Read-only contribution counts behind Top Contributors (D-39). */
export interface ContributionRepository {
  /**
   * Per-student totals of *visible* contributions: notes, questions, answers and replies
   * created in the range, upvotes on visible content cast in the range, and accepted
   * answers (dated by the answer). Without a range, all time. Students with nothing in the
   * range are omitted.
   */
  listTotals(range?: TimeRange): Promise<ContributionTotals[]>;
}
