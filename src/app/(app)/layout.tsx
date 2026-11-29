import type * as React from "react";
import { Suspense } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { MobileNavLinks } from "@/components/layout/mobile-nav-links";

/**
 * Shell for every signed-in page. Static chrome (header, navigation) is prerendered;
 * anything personal streams in behind <Suspense> and is fetched through the DAL,
 * which checks the session itself.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:pt-8 md:pb-12"
      >
        {children}
      </main>
      <Suspense fallback={<MobileNavLinks active={null} pathname={null} />}>
        <MobileNav />
      </Suspense>
    </div>
  );
}
