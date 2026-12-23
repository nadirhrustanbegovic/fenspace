import { Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Check your inbox" };

async function DevMailboxHint() {
  const { dev } = await services();
  if (!dev) return null;
  return (
    <div className="rounded-xl border border-dashed border-warning/50 bg-warning-soft p-4 text-sm text-warning-foreground">
      <p className="font-semibold">Development mode: no email was sent.</p>
      <p className="mt-1">Messages are kept in the dev mailbox instead.</p>
      <Button asChild size="sm" variant="outline" className="mt-3 bg-card">
        <Link href="/dev/mailbox">Open dev mailbox</Link>
      </Button>
    </div>
  );
}

export default function CheckEmailPage() {
  return (
    <div className="flex flex-col gap-6">
      <AuthCard
        title="Check your inbox"
        description="If that address can use FENSpace, we've emailed it a link. Open it to continue."
      >
        <div className="flex gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-brand-ink">
            <Inbox className="size-5" aria-hidden />
          </span>
          <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm text-muted-foreground">
            <li>The link works once and expires in 15 minutes.</li>
            <li>Can&apos;t find it? Check your Junk or Quarantine folder.</li>
            <li>
              Wrong address?{" "}
              <Link
                href="/login"
                className="font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                Try again
              </Link>
              .
            </li>
          </ul>
        </div>
      </AuthCard>
      <Suspense fallback={null}>
        <DevMailboxHint />
      </Suspense>
    </div>
  );
}
