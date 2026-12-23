import Link from "next/link";
import type { QaTab } from "@/domain/qa";
import { cn } from "@/lib/utils";
import { qaHref } from "./links";

const TABS: { id: QaTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "faq", label: "FAQ" },
  { id: "discussion", label: "Discussion" },
];

/** The three Q&A sections of a course, as links so each has its own URL. */
export function QaTabs({
  courseId,
  offeringId,
  current,
}: {
  courseId: string;
  offeringId: string | null;
  current: QaTab;
}) {
  return (
    <nav aria-label="Q&A sections" className="border-b">
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {TABS.map((tab) => (
          <li key={tab.id}>
            <Link
              href={qaHref(courseId, { offeringId, tab: tab.id })}
              aria-current={current === tab.id ? "page" : undefined}
              scroll={false}
              className={cn(
                "inline-flex h-10 items-center border-b-2 border-transparent px-4 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground",
                current === tab.id && "border-primary-strong text-brand-ink",
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
