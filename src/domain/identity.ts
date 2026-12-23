export const ROLES = ["student", "moderator", "admin"] as const;
export type Role = (typeof ROLES)[number];

export type UserId = string;
export type AccountStatus = "active" | "suspended";

/**
 * An application account. Contains private fields (email) and must never be sent to
 * other users; use {@link toViewer} for the signed-in user or a public DTO for others.
 */
export interface Account {
  id: UserId;
  /** Random ID used in profile URLs, so account numbers are never exposed. */
  publicId: string;
  /** Normalized (trimmed, lower-case) student email. Private. */
  email: string;
  displayName: string;
  programId: string;
  /** Optional: 1-5, where 5 means "fifth year or later". */
  yearOfStudy: number | null;
  role: Role;
  status: AccountStatus;
  emailVerifiedAt: Date;
  createdAt: Date;
}

/** The signed-in user, as they see themselves. */
export interface Viewer {
  id: UserId;
  publicId: string;
  displayName: string;
  /** Only ever shown to the viewer themselves. */
  email: string;
  programId: string;
  yearOfStudy: number | null;
  role: Role;
}

export function toViewer(account: Account): Viewer {
  return {
    id: account.id,
    publicId: account.publicId,
    displayName: account.displayName,
    email: account.email,
    programId: account.programId,
    yearOfStudy: account.yearOfStudy,
    role: account.role,
  };
}

export const ROLE_LABELS: Record<Role, string> = {
  student: "Student",
  moderator: "Moderator",
  admin: "Administrator",
};

export const YEAR_OF_STUDY_OPTIONS = [
  { value: 1, label: "1st year" },
  { value: 2, label: "2nd year" },
  { value: 3, label: "3rd year" },
  { value: 4, label: "4th year" },
  { value: 5, label: "5th year or later" },
] as const;

export function yearOfStudyLabel(year: number | null): string | null {
  return YEAR_OF_STUDY_OPTIONS.find((option) => option.value === year)?.label ?? null;
}

/** "Amina Hodžić" -> "AH", "Mirza" -> "M". */
export function initials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || displayName;
}
