"use client";

import { THEME_SCRIPT } from "./theme";

/**
 * Inline script that applies the saved theme before first paint. It only needs to run in the
 * server-rendered HTML; when React renders it in the browser it becomes an inert
 * `text/plain` block, which avoids React's "script tag while rendering" warning
 * (pattern from the Next.js "Preventing flash before hydration" guide).
 */
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  );
}
