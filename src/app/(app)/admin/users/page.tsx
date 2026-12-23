import { Search, UserRoundSearch } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import { Suspense } from "react";
import { AnimalAvatar } from "@/components/brand/animal-avatar";
import { AccessDenied } from "@/components/feedback/access-denied";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountActions } from "@/features/admin/account-actions";
import { BackLink } from "@/features/admin/back-link";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Users & roles" };

async function Accounts({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer();
  const q = (firstParam((await searchParams).q) ?? "").trim();
  const { admin } = await services();
  const accounts = await admin.searchAccounts(viewer, q);
  if (!accounts) return <AccessDenied description="This area is limited to administrators." />;

  return (
    <div className="flex flex-col gap-6">
      <Form
        action="/admin/users"
        role="search"
        className="grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <Field>
          <FieldLabel htmlFor="user-search">Find an account</FieldLabel>
          <Input
            id="user-search"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Name or email"
            maxLength={100}
            className="h-10"
          />
        </Field>
        <Button type="submit" size="lg" className="h-10">
          <Search data-icon="inline-start" aria-hidden />
          Search
        </Button>
      </Form>

      {q.length < 2 ? (
        <p className="text-sm text-muted-foreground">
          Search by name or email (at least 2 characters). Admin rights are given only with the
          server command <code className="rounded bg-muted px-1">npm run admin:grant</code>.
        </p>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={UserRoundSearch}
          title={`No accounts match “${q}”`}
          description="Check the spelling, or search by email."
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-sm" aria-label="Accounts">
          {accounts.map((account) => (
            <li key={account.id} className="flex flex-col gap-3 p-4">
              <div className="flex items-start gap-3">
                <AnimalAvatar animal={account.animal} size="md" className="mt-0.5" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium break-words text-foreground">
                      {account.displayName}
                    </span>
                    <Badge variant={account.role === "student" ? "outline" : "default"}>
                      {account.roleLabel}
                    </Badge>
                    {account.status === "suspended" ? (
                      <Badge variant="destructive">Suspended</Badge>
                    ) : null}
                    {account.isSelf ? <Badge variant="secondary">You</Badge> : null}
                  </p>
                  <p className="text-sm break-all text-muted-foreground">{account.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {account.programName ?? "Program not listed"}
                  </p>
                </div>
              </div>
              {account.canManage ? (
                <AccountActions account={account} />
              ) : (
                <p className="text-xs text-muted-foreground">
                  {account.isSelf
                    ? "You can't change your own account here."
                    : "Admins are managed with the server command only."}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <BackLink href="/admin">Admin & moderation</BackLink>
      <PageHeader
        title="Users & roles"
        description="Grant or revoke moderator access, suspend accounts and correct display names. Every change needs a reason."
      />
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
        <Accounts searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
