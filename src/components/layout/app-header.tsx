import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { HeaderSearch } from "@/features/search/header-search";
import { MainNav } from "./main-nav";
import { MainNavLinks } from "./main-nav-links";
import { UserMenuFallback, UserMenuSlot } from "./user-menu-slot";

/** Shared header for every signed-in page. The logo always returns to the dashboard. */
export function AppHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link
          href="/dashboard"
          aria-label="FENSpace, go to your dashboard"
          className="shrink-0 rounded-md"
        >
          <Logo />
        </Link>
        <Suspense fallback={<MainNavLinks active={null} pathname={null} />}>
          <MainNav />
        </Suspense>
        <div className="ml-auto flex items-center gap-1">
          <HeaderSearch />
          <ThemeToggle />
          <Suspense fallback={<UserMenuFallback />}>
            <UserMenuSlot />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
