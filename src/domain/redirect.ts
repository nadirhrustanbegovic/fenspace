export const DEFAULT_AFTER_SIGN_IN = "/dashboard";

const AUTH_PATHS = ["/login", "/register", "/verify", "/check-email"];
const PLACEHOLDER_ORIGIN = "https://fenspace.invalid";

function hasUnsafeCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f || character === "\\") return true;
  }
  return false;
}

/**
 * Turns an untrusted `next` value into a same-origin path, or returns the fallback.
 * Rejects absolute and protocol-relative URLs, backslashes and control characters
 * (open-redirect tricks), and auth pages (redirect loops).
 */
export function safeRedirectPath(input: unknown, fallback: string = DEFAULT_AFTER_SIGN_IN): string {
  if (typeof input !== "string" || input.length === 0 || input.length > 512) return fallback;
  if (!input.startsWith("/") || input.startsWith("//") || hasUnsafeCharacters(input)) {
    return fallback;
  }

  let url: URL;
  try {
    url = new URL(input, PLACEHOLDER_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return fallback;
  if (AUTH_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`))) {
    return fallback;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
