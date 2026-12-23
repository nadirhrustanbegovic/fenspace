import { FlaskConical } from "lucide-react";
import Link from "next/link";
import { services } from "@/server/container";

/**
 * Persistent notice whenever fictional data or development sign-in is active. Reads
 * configuration at request time, so a production build can never hide it by accident.
 */
export async function DevModeBanner() {
  const { config, dev } = await services();
  if (!config.usesMockData) return null;

  return (
    <aside
      aria-label="Development mode"
      className="border-b border-warning/40 bg-warning-soft text-warning-foreground"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 text-xs sm:px-6">
        <FlaskConical className="size-3.5 shrink-0" aria-hidden />
        <p>
          <strong className="font-semibold">Development mode.</strong>{" "}
          {config.usesFictionalData
            ? "All data is fictional and resets when the server restarts."
            : "Data is stored in the database. Sign-in emails go to the dev mailbox, and sign-ins end when the server restarts."}
        </p>
        {dev ? (
          <Link href="/dev/mailbox" className="font-medium underline underline-offset-2">
            Dev mailbox
          </Link>
        ) : null}
      </div>
    </aside>
  );
}
