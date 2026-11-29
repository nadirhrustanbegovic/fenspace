"use client";

import { CircleCheck } from "lucide-react";
import { useActionState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { NativeSelectOption } from "@/components/ui/native-select";
import { ANSWER_BODY_MAX_LENGTH } from "@/domain/qa";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";

export function AnswerForm({
  action,
  semesters,
}: {
  action: (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;
  /** When given (FAQ), answers can be tagged with the semester the advice is based on. */
  semesters?: { id: string; label: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, initialActionFormState);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormAlert state={state} />
      {state.status === "success" ? (
        <Alert>
          <CircleCheck aria-hidden className="text-success" />
          <AlertTitle>{state.message}</AlertTitle>
        </Alert>
      ) : null}
      <FieldGroup>
        <TextareaField
          name="body"
          label="Your answer"
          rows={6}
          maxLength={ANSWER_BODY_MAX_LENGTH}
          defaultValue={actionFieldValue(state, "body")}
          error={actionFieldError(state, "body")}
          description="Be specific and kind. Don't share answers to assessments that are still open."
        />
        {semesters ? (
          <SelectField
            name="offeringId"
            label="Semester you took the course (optional)"
            defaultValue={actionFieldValue(state, "offeringId") ?? ""}
            error={actionFieldError(state, "offeringId")}
            description="Helps others see how recent your advice is."
          >
            <NativeSelectOption value="">Not specified</NativeSelectOption>
            {semesters.map((semester) => (
              <NativeSelectOption key={semester.id} value={semester.id}>
                {semester.label}
              </NativeSelectOption>
            ))}
          </SelectField>
        ) : null}
      </FieldGroup>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Posting…" : "Post answer"}
        </Button>
      </div>
    </form>
  );
}
