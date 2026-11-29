import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type * as React from "react";
import { Suspense } from "react";
import { DevModeBanner } from "@/components/layout/dev-mode-banner";
import { cn } from "@/lib/utils";
import "./globals.css";

// Self-hosted at build time by next/font; browsers never contact Google.
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "FENSpace", template: "%s · FENSpace" },
  description: "Weekly study notes and course Q&A, shared and ranked by IUS students.",
  applicationName: "FENSpace",
};

export const viewport: Viewport = {
  themeColor: "#17365D",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", inter.variable)}>
      <body className="min-h-dvh antialiased">
        <a
          href="#main-content"
          className="sr-only rounded-md bg-card px-3 py-2 font-medium shadow focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
        >
          Skip to main content
        </a>
        <Suspense fallback={null}>
          <DevModeBanner />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
