"use client";

import { CircleCheck, Clock } from "lucide-react";
import { useActionState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { requestSignInAction } from "./actions";
import { fieldError, fieldValue, initialFormState } from "./form-state";

export type LoginNotice = "signed-out" | "expired" | null;

export function LoginForm({
  next,
  notice,
  emailDomain,
}: {
  next?: string;
  notice: LoginNotice;
  emailDomain: string;
}) {
  const [state, formAction, pending] = useActionState(requestSignInAction, initialFormState);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      {notice === "signed-out" && state.status === "idle" ? (
        <Alert>
          <CircleCheck aria-hidden />
          <AlertTitle>You&apos;re signed out.</AlertTitle>
        </Alert>
      ) : null}
      {notice === "expired" && state.status === "idle" ? (
        <Alert>
          <Clock aria-hidden />
          <AlertTitle>Your session has ended.</AlertTitle>
          <AlertDescription>Please sign in again to continue.</AlertDescription>
        </Alert>
      ) : null}
      <FormAlert state={state} />

      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FieldGroup>
        <TextField
          name="email"
          label="IUS student email"
          type="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          placeholder={`name.surname@${emailDomain}`}
          defaultValue={fieldValue(state, "email")}
          error={fieldError(state, "email")}
          required
        />
      </FieldGroup>
      <Button type="submit" size="lg" className="h-10" disabled={pending}>
        {pending ? "Sending link…" : "Email me a sign-in link"}
      </Button>
    </form>
  );
}
