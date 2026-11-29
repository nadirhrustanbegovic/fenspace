import { ShieldX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "./empty-state";

export function AccessDenied({
  description = "This area is limited to moderators and administrators.",
}: {
  description?: string;
}) {
  return (
    <EmptyState
      icon={ShieldX}
      title="You don't have access to this area"
      description={description}
      action={
        <Button asChild variant="outline">
          <Link href="/dashboard">Back to your dashboard</Link>
        </Button>
      }
    />
  );
}
