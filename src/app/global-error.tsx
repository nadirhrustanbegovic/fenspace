"use client";

import { useEffect } from "react";

/**
 * Last-resort error page (e.g. invalid server configuration). It replaces the root
 * layout, so it ships its own minimal styles and never shows error details.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#F4F6FA",
          color: "#1E293B",
          fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        }}
      >
        <title>Something went wrong · FENSpace</title>
        <main style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ color: "#17365D", fontSize: 24, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ color: "#51607A", lineHeight: 1.5 }}>
            FENSpace is temporarily unavailable. Please try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: 16,
              padding: "10px 18px",
              borderRadius: 8,
              border: 0,
              background: "#2A6BC4",
              color: "#FFFFFF",
              fontSize: 15,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
