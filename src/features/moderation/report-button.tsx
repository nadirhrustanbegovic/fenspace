"use client";

import { Flag } from "lucide-react";
import { useActionState, useId, useState } from "react";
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
import { FieldError } from "@/components/ui/field";
import {
  REPORT_DETAILS_MAX_LENGTH,
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  type ContentType,
} from "@/domain/moderation";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";
import { reportAction } from "./actions";

/** "Report" for other people's content. The author never learns who reported it. */
export function ReportButton({
  targetType,
  targetId,
  subject,
  reported,
}: {
  targetType: ContentType;
  targetId: string;
  /** e.g. "this note" or "answer by Lena Sample", for the dialog title. */
  subject: string;
  reported: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const reasonsId = useId();
  const [state, formAction, sending] = useActionState(
    async (previous: ActionFormState, formData: FormData) => {
      const result = await reportAction(targetType, targetId, previous, formData);
      if (result.status === "success") {
        setDone(result.message ?? "Reported.");
        setOpen(false);
      }
      return result;
    },
    initialActionFormState,
  );

  if (reported || done) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" role="status">
        <Flag className="size-3.5" aria-hidden />
        {done ?? "Reported"}
      </span>
    );
  }

  const reasonError = actionFieldError(state, "reason");
  const chosen = actionFieldValue(state, "reason");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost" className="text-muted-foreground">
          <Flag data-icon="inline-start" aria-hidden />
          Report
          <span className="sr-only"> {subject}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report {subject}</DialogTitle>
          <DialogDescription>
            A moderator will look at it. The author won&apos;t see who reported it.
          </DialogDescription>
        </DialogHeader>
        <form action={formAction} noValidate className="flex flex-col gap-5">
          <FormAlert state={state.status === "success" ? { status: "idle" } : state} />
          <fieldset
            className="flex flex-col gap-2"
            aria-describedby={reasonError ? `${reasonsId}-error` : undefined}
          >
            <legend className="mb-1 text-sm font-medium">What&apos;s wrong?</legend>
            {REPORT_REASONS.map((reason) => (
              <label
                key={reason}
                className="flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm has-checked:border-primary-strong/50 has-checked:bg-accent"
              >
                <input
                  type="radio"
                  name="reason"
                  value={reason}
                  defaultChecked={chosen === reason}
                  className="size-4 accent-[var(--primary-strong)]"
                />
                {REPORT_REASON_LABELS[reason]}
              </label>
            ))}
            {reasonError ? <FieldError id={`${reasonsId}-error`}>{reasonError}</FieldError> : null}
          </fieldset>
          <TextareaField
            name="details"
            label="Details (optional)"
            rows={3}
            maxLength={REPORT_DETAILS_MAX_LENGTH}
            defaultValue={actionFieldValue(state, "details") ?? ""}
            error={actionFieldError(state, "details")}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={sending}>
              {sending ? "Sending…" : "Send report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
