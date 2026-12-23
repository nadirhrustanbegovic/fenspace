"use client";

import { useEffect, useLayoutEffect } from "react";
import { applyTheme } from "@/components/theme/theme-store";

/*
 * This page replaces the root layout, so globals.css and the theme script are not loaded.
 * It ships a minimal copy of the palette: light by default, dark from data-theme or, before
 * the effect runs, from the system preference.
 */
const STYLES = `
:root { color-scheme: light; --bg: #f6f7f3; --fg: #1c2118; --ink: #22301a; --muted: #5a6152;
  --btn: #b1d330; --btn-fg: #1a2406; --ring: #5c7f12; }
:root[data-theme="dark"] { color-scheme: dark; --bg: #111410; --fg: #e6e9e1; --ink: #f0f3ea;
  --muted: #a0a795; --ring: #b1d330; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { color-scheme: dark; --bg: #111410; --fg: #e6e9e1;
    --ink: #f0f3ea; --muted: #a0a795; --ring: #b1d330; }
}
body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: var(--bg);
  color: var(--fg); font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
button { margin-top: 16px; padding: 10px 18px; border-radius: 8px; border: 0; font-size: 15px;
  font-weight: 500; background: var(--btn); color: var(--btn-fg); cursor: pointer; }
button:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
`;

/**
 * Last-resort error page (e.g. invalid server configuration). It replaces the root
 * layout, so it ships its own minimal styles and never shows error details.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  useLayoutEffect(() => {
    applyTheme();
  }, []);

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <title>Something went wrong · FENSpace</title>
        <style>{STYLES}</style>
        <main style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ color: "var(--ink)", fontSize: 24, marginBottom: 8 }}>
            Something went wrong
          </h1>
          <p style={{ color: "var(--muted)", lineHeight: 1.5 }}>
            FENSpace is temporarily unavailable. Please try again in a moment.
          </p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
