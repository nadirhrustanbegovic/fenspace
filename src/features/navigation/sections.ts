export type SectionId = "home" | "courses" | "contributors";

export interface NavItem {
  id: SectionId;
  label: string;
  /** Label in the mobile tab bar. */
  shortLabel: string;
  href: "/dashboard" | "/courses" | "/contributors";
  /** Paths that belong to this tab, so it stays highlighted on pages inside it. */
  pattern: RegExp;
}

/**
 * Primary navigation, shared by the desktop header and the mobile tab bar. To add a tab,
 * add an entry (and its page); the first matching pattern wins.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "home",
    label: "Home",
    shortLabel: "Home",
    href: "/dashboard",
    pattern: /^\/dashboard(\/|$)/,
  },
  {
    id: "courses",
    label: "Courses",
    shortLabel: "Courses",
    href: "/courses",
    // Everything inside a course (notes, weeks, uploads, Q&A, question threads) is part
    // of Courses; the course header switches between Study notes and Course Q&A.
    pattern: /^\/(courses|questions)(\/|$)/,
  },
  {
    id: "contributors",
    label: "Top Contributors",
    shortLabel: "Top",
    href: "/contributors",
    pattern: /^\/contributors(\/|$)/,
  },
];

export function getActiveSection(pathname: string): SectionId | null {
  return NAV_ITEMS.find((item) => item.pattern.test(pathname))?.id ?? null;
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
