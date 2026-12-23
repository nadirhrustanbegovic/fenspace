import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/domain/identity";
import { services } from "@/server/container";
import { devSignInAction } from "./actions";

/** Development only: one-click sign-in as fictional demo accounts. Renders nothing otherwise. */
export async function DevSignInPanel() {
  const { dev } = await services();
  if (!dev) return null;
  const accounts = await dev.listDemoAccounts();

  // With a real database there are no fictional demo accounts: sign in by emailed link.
  if (accounts.length === 0) {
    return (
      <section
        aria-labelledby="dev-sign-in-title"
        className="rounded-xl border border-dashed border-warning/50 bg-warning-soft p-4 text-warning-foreground"
      >
        <h2 id="dev-sign-in-title" className="text-sm font-semibold">
          Development sign-in
        </h2>
        <p className="mt-1 text-xs">
          Emails aren&apos;t really sent in development. Request a link, then open it from the{" "}
          <Link href="/dev/mailbox" className="font-medium underline underline-offset-2">
            dev mailbox
          </Link>
          .
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="dev-sign-in-title"
      className="rounded-xl border border-dashed border-warning/50 bg-warning-soft p-4 text-warning-foreground"
    >
      <h2 id="dev-sign-in-title" className="text-sm font-semibold">
        Development shortcuts
      </h2>
      <p className="mt-1 text-xs">
        Sign in instantly as a fictional account to try different roles. Only available in mock
        mode.
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {accounts.map((account) => (
          <li key={account.id}>
            <form action={devSignInAction}>
              <input type="hidden" name="accountId" value={account.id} />
              <Button
                type="submit"
                variant="outline"
                className="h-auto w-full flex-col items-start gap-0.5 bg-card px-3 py-2 text-left whitespace-normal"
              >
                <span className="font-medium text-foreground">{account.displayName}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {ROLE_LABELS[account.role]} · {account.programName}
                </span>
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs">
        Testing the email flow?{" "}
        <Link href="/dev/mailbox" className="font-medium underline underline-offset-2">
          Open the dev mailbox
        </Link>
      </p>
    </section>
  );
}
