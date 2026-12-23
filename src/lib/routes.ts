/** Paths that require a signed-in student. Checked optimistically by the proxy. */
export const PROTECTED_PATH_PREFIXES = [
  "/dashboard",
  "/courses",
  "/contributors",
  "/people",
  "/questions",
  "/search",
  "/profile",
  "/admin",
] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PATH_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));
}

/** Development-only tools (dev mailbox). Hidden unless mock auth is active outside production. */
export function isDevToolsPath(pathname: string): boolean {
  return matchesPrefix(pathname, "/dev");
}
