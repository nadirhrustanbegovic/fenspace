import { Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SEARCH_MAX_LENGTH } from "@/domain/search";

/** Search box in the header (desktop) and a search link (mobile). */
export function HeaderSearch() {
  return (
    <>
      <Form action="/search" role="search" className="hidden xl:block">
        <label htmlFor="header-search" className="sr-only">
          Search FENSpace
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            id="header-search"
            name="q"
            type="search"
            placeholder="Search notes, questions…"
            maxLength={SEARCH_MAX_LENGTH}
            className="h-9 w-56 rounded-md border bg-background pr-3 pl-8 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        </div>
      </Form>
      <Button asChild variant="ghost" size="icon" className="xl:hidden">
        <Link href="/search" aria-label="Search">
          <Search aria-hidden />
        </Link>
      </Button>
    </>
  );
}
