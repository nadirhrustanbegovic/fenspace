import Link from "next/link";
import { ariaCurrentFor, NAV_ITEMS, type SectionId } from "@/features/navigation/sections";
import { cn } from "@/lib/utils";
import { NavIcon } from "./nav-icon";

/**
 * Presentational desktop navigation. Rendered without an active item in the static
 * shell, then by <MainNav> with the current section once the URL is known.
 */
export function MainNavLinks({
  active,
  pathname,
}: {
  active: SectionId | null;
  pathname: string | null;
}) {
  return (
    <nav aria-label="Main" className="hidden md:block">
      <ul className="flex items-center gap-1">
        {NAV_ITEMS.map((item) => {
          const current = ariaCurrentFor(item, active, pathname);
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={current}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
                  current && "bg-accent text-brand-navy",
                )}
              >
                <NavIcon id={item.id} className="size-4" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
