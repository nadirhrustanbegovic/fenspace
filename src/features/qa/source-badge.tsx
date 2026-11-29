import { BadgeCheck, UsersRound } from "lucide-react";
import type { InformationSource } from "@/domain/catalog";
import { cn } from "@/lib/utils";

/** Makes the origin of course information explicit: official vs. student-reported. */
export function SourceBadge({ source, note }: { source: InformationSource; note?: string }) {
  const official = source === "official";
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span
        className={cn(
          "inline-flex h-5 items-center gap-1 rounded-full px-2 font-medium",
          official ? "bg-success-soft text-success" : "bg-warning-soft text-warning-foreground",
        )}
      >
        {official ? (
          <BadgeCheck className="size-3.5" aria-hidden />
        ) : (
          <UsersRound className="size-3.5" aria-hidden />
        )}
        {official ? "Official" : "Student-reported"}
      </span>
      {note ? <span>{note}</span> : null}
    </p>
  );
}
