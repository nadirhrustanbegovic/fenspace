"use client";

import { MessageSquareReply } from "lucide-react";
import { useActionState, useState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import { Button } from "@/components/ui/button";
import { REPLY_BODY_MAX_LENGTH } from "@/domain/qa";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";

/** Collapsed "Reply" button that opens a small reply box under an answer. */
export function ReplyForm({
  action,
  answerAuthor,
}: {
  action: (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;
  answerAuthor: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (previous: ActionFormState, formData: FormData) => {
      const result = await action(previous, formData);
      if (result.status === "success") setOpen(false);
      return result;
    },
    initialActionFormState,
  );

  if (!open) {
    return (
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="self-start"
        onClick={() => setOpen(true)}
      >
        <MessageSquareReply data-icon="inline-start" aria-hidden />
        Reply
        <span className="sr-only"> to {answerAuthor}</span>
      </Button>
    );
  }

  return (
    <form action={formAction} noValidate className="flex w-full flex-col gap-3">
      <FormAlert state={state} />
      <TextareaField
        name="body"
        label={`Reply to ${answerAuthor}`}
        rows={3}
        maxLength={REPLY_BODY_MAX_LENGTH}
        defaultValue={actionFieldValue(state, "body")}
        error={actionFieldError(state, "body")}
        autoFocus
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Posting…" : "Post reply"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
