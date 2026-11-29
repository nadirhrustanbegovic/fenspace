"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { confirmSignInAction } from "./actions";
import { initialFormState } from "./form-state";

/**
 * Sign-in is confirmed with a POST rather than on page load, so email security scanners
 * that pre-open links (common with Microsoft 365) can't use up the one-time token.
 */
export function VerifyForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(confirmSignInAction, initialFormState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormAlert state={state}>
        <Link href="/login" className="font-medium">
          Request a new link
        </Link>
      </FormAlert>
      {state.status === "error" ? null : (
        <Button type="submit" size="lg" className="h-10" disabled={pending}>
          {pending ? "Signing you in…" : "Continue to FENSpace"}
        </Button>
      )}
    </form>
  );
}
