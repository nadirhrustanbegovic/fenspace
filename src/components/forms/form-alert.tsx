import { CircleAlert } from "lucide-react";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Form-level error summary. Field-level errors render next to their fields. */
export function FormAlert({
  state,
  children,
}: {
  state: { status: string; message?: string | null };
  children?: React.ReactNode;
}) {
  if (state.status !== "error" || !state.message) return null;
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden />
      <AlertTitle>{state.message}</AlertTitle>
      {children ? <AlertDescription>{children}</AlertDescription> : null}
    </Alert>
  );
}
