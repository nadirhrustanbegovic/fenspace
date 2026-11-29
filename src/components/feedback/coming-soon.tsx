import type { LucideIcon } from "lucide-react";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "./empty-state";

/** Placeholder for a section scheduled in a later milestone. */
export function ComingSoon({
  icon,
  title,
  description,
  milestone,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description: React.ReactNode;
  milestone: string;
  action?: React.ReactNode;
}) {
  return (
    <EmptyState icon={icon} title={title} description={description} action={action}>
      <Badge variant="secondary">Planned for {milestone}</Badge>
    </EmptyState>
  );
}
