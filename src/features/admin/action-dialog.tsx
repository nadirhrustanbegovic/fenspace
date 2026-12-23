"use client";

import type * as React from "react";
import { useActionState, useState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { MODERATION_NOTE_MAX_LENGTH } from "@/domain/moderation";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";

type FormAction = (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;

/** A dialog with a form and a required reason, which is kept in the audit log. */
export function ActionDialog({
  trigger,
  title,
  description,
  submitLabel,
  destructive = false,
  action,
  children,
}: {
  trigger: React.ReactNode;
  title: string;
  description: React.ReactNode;
  submitLabel: string;
  destructive?: boolean;
  action: FormAction;
  /** Extra fields, rendered above the reason. */
  children?: (state: ActionFormState) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, saving] = useActionState(
    async (previous: ActionFormState, formData: FormData) => {
      const result = await action(previous, formData);
      if (result.status === "success") setOpen(false);
      return result;
    },
    initialActionFormState,
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form action={formAction} noValidate className="flex flex-col gap-5">
          <FormAlert state={state.status === "success" ? { status: "idle" } : state} />
          {children?.(state)}
          <TextareaField
            name="note"
            label="Reason"
            description="Kept in the audit log."
            rows={3}
            maxLength={MODERATION_NOTE_MAX_LENGTH}
            defaultValue={actionFieldValue(state, "note") ?? ""}
            error={actionFieldError(state, "note")}
            required
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="submit"
              variant={destructive ? "destructive" : "default"}
              disabled={saving}
            >
              {saving ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** "Saved." next to a form's button after a successful save. */
export function SavedStatus({ state }: { state: ActionFormState }) {
  if (state.status !== "success") return null;
  return (
    <p role="status" className="text-sm text-primary-strong">
      {state.message ?? "Saved."}
    </p>
  );
}
