import type { Role } from "./identity";

const STUDENT_PERMISSIONS = [
  "content:create",
  "content:vote",
  "content:report",
  "rating:submit",
] as const;

const MODERATOR_PERMISSIONS = [
  ...STUDENT_PERMISSIONS,
  "moderation:review",
  "moderation:act",
  "faq:manage",
] as const;

const ADMIN_PERMISSIONS = [
  ...MODERATOR_PERMISSIONS,
  "catalog:manage",
  "roles:manage",
  "audit:read",
] as const;

export type Permission = (typeof ADMIN_PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  student: new Set<Permission>(STUDENT_PERMISSIONS),
  moderator: new Set<Permission>(MODERATOR_PERMISSIONS),
  admin: new Set<Permission>(ADMIN_PERMISSIONS),
};

/**
 * Role-based permission check. This is the single source of truth for authorization
 * decisions; services and route guards must call it rather than comparing roles.
 */
export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}
