import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { getViewer } from "@/server/auth/session";

function GuestActions() {
  return (
    <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
      <Button asChild variant="ghost" size="lg">
        <Link href="/login">Log in</Link>
      </Button>
      <Button asChild size="lg">
        <Link href="/register">Get started</Link>
      </Button>
    </nav>
  );
}

async function HeaderActions() {
  const viewer = await getViewer();
  if (!viewer) return <GuestActions />;
  return (
    <Button asChild size="lg">
      <Link href="/dashboard">
        Open dashboard
        <ArrowRight data-icon="inline-end" aria-hidden />
      </Link>
    </Button>
  );
}

export function PublicHeader() {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="FENSpace home" className="shrink-0 rounded-md">
          <Logo />
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <Suspense fallback={<GuestActions />}>
            <HeaderActions />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
