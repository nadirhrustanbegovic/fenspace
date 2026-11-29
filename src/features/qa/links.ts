import type { DiscussionSort, QaTab } from "@/domain/qa";

export function qaHref(
  courseId: string,
  options: { offeringId?: string | null; tab?: QaTab; sort?: DiscussionSort; page?: number } = {},
): string {
  const query = new URLSearchParams();
  if (options.offeringId) query.set("offering", options.offeringId);
  if (options.tab && options.tab !== "overview") query.set("tab", options.tab);
  if (options.sort && options.sort !== "latest") query.set("sort", options.sort);
  if (options.page && options.page > 1) query.set("page", String(options.page));
  const search = query.toString();
  return `/courses/${encodeURIComponent(courseId)}/qa${search ? `?${search}` : ""}`;
}

export function questionHref(questionId: string): string {
  return `/questions/${encodeURIComponent(questionId)}`;
}

/** Anchor of the answer form on a question page (unique per question: pages stay mounted). */
export function composeAnchor(questionId: string): string {
  return `compose-${questionId}`;
}

export function askHref(courseId: string, offeringId?: string | null): string {
  const base = `/courses/${encodeURIComponent(courseId)}/qa/ask`;
  return offeringId ? `${base}?offering=${encodeURIComponent(offeringId)}` : base;
}
