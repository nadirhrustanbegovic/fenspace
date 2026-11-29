export type SectionId = "home" | "notes" | "qa" | "courses";

export interface NavItem {
  id: SectionId;
  label: string;
  shortLabel: string;
  href: "/dashboard" | "/notes" | "/qa" | "/courses";
}

/** Primary navigation, shared by the desktop header and the mobile tab bar. */
export const NAV_ITEMS: readonly NavItem[] = [
  { id: "home", label: "Home", shortLabel: "Home", href: "/dashboard" },
  { id: "notes", label: "Study Notes", shortLabel: "Notes", href: "/notes" },
  { id: "qa", label: "Course Q&A", shortLabel: "Q&A", href: "/qa" },
  { id: "courses", label: "My Courses", shortLabel: "Courses", href: "/courses" },
];

const SECTION_PATTERNS: readonly [SectionId, RegExp][] = [
  ["home", /^\/dashboard(\/|$)/],
  // Course pages belong to the feature they show, so the header stays on "Study
  // Notes" or "Course Q&A" while a student works inside a course.
  ["notes", /^\/(notes(\/|$)|courses\/[^/]+\/notes(\/|$))/],
  ["qa", /^\/(qa(\/|$)|questions(\/|$)|courses\/[^/]+\/qa(\/|$))/],
  ["courses", /^\/courses(\/|$)/],
];

export function getActiveSection(pathname: string): SectionId | null {
  return SECTION_PATTERNS.find(([, pattern]) => pattern.test(pathname))?.[0] ?? null;
}

/** `aria-current` value for a nav link: "page" on the section's own page, "true" inside it. */
export function ariaCurrentFor(
  item: NavItem,
  active: SectionId | null,
  pathname: string | null,
): "page" | "true" | undefined {
  if (item.id !== active) return undefined;
  return pathname === item.href ? "page" : "true";
}
