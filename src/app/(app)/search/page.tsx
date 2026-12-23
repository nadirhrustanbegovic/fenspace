import {
  BookOpen,
  FileText,
  MessageCircleQuestion,
  MessagesSquare,
  Search,
  SearchX,
} from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import type * as React from "react";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SEARCH_MAX_LENGTH, SEARCH_MIN_LENGTH } from "@/domain/search";
import { pluralize } from "@/lib/format";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import type { SearchResultView } from "@/server/services/search-service";

export const metadata: Metadata = { title: "Search" };

function ResultGroup({
  title,
  icon: Icon,
  results,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  results: SearchResultView[];
}) {
  if (results.length === 0) return null;
  const id = `search-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="flex items-center gap-2 text-lg font-semibold text-foreground">
        <Icon className="size-5 text-primary-strong" aria-hidden />
        {title}
        <span className="text-sm font-normal text-muted-foreground">({results.length})</span>
      </h2>
      <ul className="divide-y rounded-xl border bg-card shadow-sm">
        {results.map((result) => (
          <li key={result.id} className="flex flex-col gap-1 p-4">
            <Link
              href={result.href}
              className="font-medium break-words text-foreground underline-offset-4 hover:underline"
            >
              {result.title}
            </Link>
            {result.excerpt ? (
              <p className="text-sm break-words text-muted-foreground">{result.excerpt}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">{result.context}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer();
  const q = firstParam((await searchParams).q) ?? "";
  const { search } = await services();
  const view = await search.search(viewer, q);
  const total =
    view.courses.length + view.notes.length + view.questions.length + view.answers.length;

  return (
    <div className="flex flex-col gap-8">
      <Form
        action="/search"
        role="search"
        className="grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <Field>
          <FieldLabel htmlFor="search-query">Search FENSpace</FieldLabel>
          <Input
            id="search-query"
            name="q"
            type="search"
            defaultValue={view.query}
            placeholder="e.g. recursion, midterm, CSX 101"
            className="h-10"
            maxLength={SEARCH_MAX_LENGTH}
          />
        </Field>
        <Button type="submit" size="lg" className="h-10">
          <Search data-icon="inline-start" aria-hidden />
          Search
        </Button>
      </Form>

      {!view.searched ? (
        <p className="text-sm text-muted-foreground">
          Search courses, notes, questions and answers. Use at least {SEARCH_MIN_LENGTH} characters.
        </p>
      ) : total === 0 ? (
        <EmptyState
          icon={SearchX}
          title={`Nothing found for “${view.query}”`}
          description="Try fewer or different words. Every word you type has to appear in a result."
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {pluralize(total, "result")} for “{view.query}”
          </p>
          <ResultGroup title="Courses" icon={BookOpen} results={view.courses} />
          <ResultGroup title="Notes" icon={FileText} results={view.notes} />
          <ResultGroup title="Questions" icon={MessageCircleQuestion} results={view.questions} />
          <ResultGroup title="Answers" icon={MessagesSquare} results={view.answers} />
        </>
      )}
    </div>
  );
}

export default function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <PageHeader title="Search" description="Find courses, shared notes, questions and answers." />
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
