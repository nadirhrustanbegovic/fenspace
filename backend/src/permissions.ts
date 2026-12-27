// What each role may do. Routes ask can() instead of comparing roles, so this list is the
// single place where permissions are decided.

export type Role = "student" | "moderator" | "admin";

export const ROLES: Role[] = ["student", "moderator", "admin"];

export const ROLE_LABELS: Record<Role, string> = {
  student: "Student",
  moderator: "Moderator",
  admin: "Administrator",
};

export type Permission =
  | "content:create"
  | "content:vote"
  | "content:report"
  | "rating:submit"
  | "moderation:review"
  | "moderation:act"
  | "faq:manage"
  | "catalog:manage"
  | "roles:manage"
  | "audit:read";

const STUDENT: Permission[] = ["content:create", "content:vote", "content:report", "rating:submit"];
const MODERATOR: Permission[] = STUDENT.concat([
  "moderation:review",
  "moderation:act",
  "faq:manage",
]);
const ADMIN: Permission[] = MODERATOR.concat(["catalog:manage", "roles:manage", "audit:read"]);

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  student: STUDENT,
  moderator: MODERATOR,
  admin: ADMIN,
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].indexOf(permission) !== -1;
}

/** Unknown values count as the lowest role: fail closed. */
export function toRole(value: unknown): Role {
  return value === "moderator" || value === "admin" ? value : "student";
}
