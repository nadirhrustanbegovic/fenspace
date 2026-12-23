"use client";

import { CircleCheck, Plus } from "lucide-react";
import { useActionState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { FAQ_BODY_MAX_LENGTH, QUESTION_TITLE_MAX_LENGTH } from "@/domain/qa";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";

/** Moderators only (checked on the server): add a curated FAQ question to a course. */
export function FaqCreateForm({
  action,
}: {
  action: (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionFormState);

  return (
    <details className="group rounded-xl border border-dashed bg-card p-4">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-primary-strong">
        <Plus className="size-4 transition-transform group-open:rotate-45" aria-hidden />
        Add a FAQ question (moderators)
      </summary>
      <form action={formAction} noValidate className="mt-4 flex flex-col gap-4">
        <FormAlert state={state} />
        {state.status === "success" ? (
          <Alert>
            <CircleCheck aria-hidden className="text-success" />
            <AlertTitle>{state.message}</AlertTitle>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField
            name="title"
            label="Question"
            maxLength={QUESTION_TITLE_MAX_LENGTH}
            placeholder="e.g. Is the final exam cumulative?"
            defaultValue={actionFieldValue(state, "title")}
            error={actionFieldError(state, "title")}
            required
          />
          <TextareaField
            name="body"
            label="Clarification (optional)"
            rows={2}
            maxLength={FAQ_BODY_MAX_LENGTH}
            defaultValue={actionFieldValue(state, "body")}
            error={actionFieldError(state, "body")}
          />
        </FieldGroup>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "Adding…" : "Add to FAQ"}
          </Button>
        </div>
      </form>
    </details>
  );
}
