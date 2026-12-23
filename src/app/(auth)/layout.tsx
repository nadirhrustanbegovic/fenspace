import Link from "next/link";
import type * as React from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <Link href="/" aria-label="FENSpace home" className="rounded-md">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>
      <main id="main-content" className="flex flex-1 justify-center px-4 pt-2 pb-16 sm:pt-8">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="px-4 pb-6 text-center text-xs text-muted-foreground">
        Independent student project, not an official IUS service ·{" "}
        <Link href="/guidelines" className="underline underline-offset-2 hover:text-foreground">
          Community guidelines
        </Link>
      </footer>
    </div>
  );
}
