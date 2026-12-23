import Link from "next/link";
import { ariaCurrentFor, NAV_ITEMS, type SectionId } from "@/features/navigation/sections";
import { cn } from "@/lib/utils";
import { NavIcon } from "./nav-icon";

/** Bottom tab bar on small screens: core features stay one tap away. */
export function MobileNavLinks({
  active,
  pathname,
}: {
  active: SectionId | null;
  pathname: string | null;
}) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {/* Tabs share the width equally, however many there are. */}
      <ul className="mx-auto flex max-w-md">
        {NAV_ITEMS.map((item) => {
          const current = ariaCurrentFor(item, active, pathname);
          return (
            <li key={item.id} className="flex-1">
              <Link
                href={item.href}
                aria-current={current}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
                  current && "text-primary-strong",
                )}
              >
                <NavIcon id={item.id} className="size-5" />
                {item.shortLabel}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
