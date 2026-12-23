/**
 * Theme preference: light, dark, or follow the operating system ("system", the default).
 * The choice lives in localStorage only, so the server never needs to read it and pages
 * stay statically prerendered. The resolved theme is written to `<html data-theme>`.
 */
export const THEME_STORAGE_KEY = "fenspace-theme";
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = Exclude<ThemePreference, "system">;

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/**
 * Runs in `<head>` before first paint, so a dark-theme visitor never sees a light flash.
 * Keep it in step with `applyTheme` in theme-store.ts. It needs a CSP nonce once the
 * strict Content-Security-Policy from the hardening phase is in place.
 */
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});var d=p==="dark"||(p!=="light"&&window.matchMedia(${JSON.stringify(
  DARK_SCHEME_QUERY,
)}).matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;
