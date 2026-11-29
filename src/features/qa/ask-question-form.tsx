"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { NativeSelectOption } from "@/components/ui/native-select";
import { QUESTION_BODY_MAX_LENGTH, QUESTION_TITLE_MAX_LENGTH } from "@/domain/qa";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";

export function AskQuestionForm({
  action,
  semesters,
  defaultSemesterId,
  cancelHref,
}: {
  action: (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;
  semesters: { id: string; label: string }[];
  defaultSemesterId: string | null;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionFormState);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <FormAlert state={state} />
      <FieldGroup>
        <TextField
          name="title"
          label="Your question"
          maxLength={QUESTION_TITLE_MAX_LENGTH}
          placeholder="e.g. Which chapters does the midterm cover?"
          defaultValue={actionFieldValue(state, "title")}
          error={actionFieldError(state, "title")}
          description="Ask one clear question, so others can find and answer it."
          required
        />
        <TextareaField
          name="body"
          label="Details (optional)"
          rows={6}
          maxLength={QUESTION_BODY_MAX_LENGTH}
          defaultValue={actionFieldValue(state, "body")}
          error={actionFieldError(state, "body")}
          description="Add context: what you've tried, which week or assignment it's about."
        />
        <SelectField
          name="offeringId"
          label="Semester (optional)"
          defaultValue={actionFieldValue(state, "offeringId") ?? defaultSemesterId ?? ""}
          error={actionFieldError(state, "offeringId")}
        >
          <NativeSelectOption value="">Not specific to a semester</NativeSelectOption>
          {semesters.map((semester) => (
            <NativeSelectOption key={semester.id} value={semester.id}>
              {semester.label}
            </NativeSelectOption>
          ))}
        </SelectField>
      </FieldGroup>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" className="h-10" disabled={pending}>
          {pending ? "Posting…" : "Post question"}
        </Button>
        <Button asChild variant="outline" size="lg" className="h-10">
          <Link href={cancelHref}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
