import { Inbox, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Dev mailbox", robots: { index: false } };

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Europe/Sarajevo",
});

async function MailboxList() {
  const { dev } = await services();
  if (!dev) notFound();
  const messages = await dev.listMailbox();

  if (messages.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="No emails yet"
        description="Register or request a sign-in link, then refresh this page."
      />
    );
  }

  return (
    <ol className="flex flex-col gap-4">
      {messages.map((message) => (
        <li key={message.id}>
          <article
            aria-labelledby={`${message.id}-subject`}
            className="rounded-xl border bg-card p-5 shadow-sm"
          >
            <h2 id={`${message.id}-subject`} className="font-semibold text-brand-navy">
              {message.subject}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              To {message.to} · {timeFormat.format(message.sentAt)}
            </p>
            <pre className="mt-4 font-sans text-sm whitespace-pre-wrap text-foreground">
              {message.text}
            </pre>
            {message.links.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {message.links.map((href) => (
                  <Button key={href} asChild size="sm">
                    <a href={href}>Open link</a>
                  </Button>
                ))}
              </div>
            ) : null}
          </article>
        </li>
      ))}
    </ol>
  );
}

export default function DevMailboxPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <header className="mb-8 flex items-center justify-between gap-4">
        <Link href="/" aria-label="FENSpace home" className="rounded-md">
          <Logo />
        </Link>
        <Button asChild variant="outline" size="sm">
          <Link href="/dev/mailbox" prefetch={false}>
            <RefreshCw data-icon="inline-start" aria-hidden />
            Refresh
          </Link>
        </Button>
      </header>
      <main id="main-content" className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-brand-navy">Dev mailbox</h1>
          <p className="mt-1 text-muted-foreground">
            Emails FENSpace would have sent, newest first. In mock mode nothing leaves this machine.
            This page doesn&apos;t exist outside development.
          </p>
        </div>
        <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
          <MailboxList />
        </Suspense>
      </main>
    </div>
  );
}
