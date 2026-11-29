"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main
      id="main-content"
      className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center"
    >
      <h1 className="text-2xl font-semibold tracking-tight text-brand-navy">
        Something went wrong
      </h1>
      <p className="max-w-md text-muted-foreground">
        We couldn&apos;t load this page. Please try again in a moment.
      </p>
      <Button size="lg" onClick={() => retry()}>
        Try again
      </Button>
    </main>
  );
}
