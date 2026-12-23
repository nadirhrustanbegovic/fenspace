"use client";

import { EyeOff, Lock, LockOpen, RotateCcw, ThumbsUp } from "lucide-react";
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
import { MODERATION_NOTE_MAX_LENGTH, type ContentType } from "@/domain/moderation";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";
import { moderateAction, type ModerationKind } from "./actions";

const COPY: Record<
  ModerationKind,
  { label: string; title: string; description: string; submit: string; icon: typeof EyeOff }
> = {
  hide: {
    label: "Hide",
    title: "Hide",
    description:
      "Students will no longer see it, and it stops counting in rankings and points. Open reports on it are resolved. You can restore it from the moderation queue.",
    submit: "Hide",
    icon: EyeOff,
  },
  restore: {
    label: "Restore",
    title: "Restore",
    description: "It becomes visible to students again.",
    submit: "Restore",
    icon: RotateCcw,
  },
  dismiss: {
    label: "Keep and dismiss reports",
    title: "Dismiss the reports on",
    description: "Nothing changes for students. The reports are closed as dismissed.",
    submit: "Dismiss reports",
    icon: ThumbsUp,
  },
  lock: {
    label: "Lock",
    title: "Lock",
    description:
      "Nobody can add answers or replies while it's locked. Students can still read and vote.",
    submit: "Lock discussion",
    icon: Lock,
  },
  unlock: {
    label: "Unlock",
    title: "Unlock",
    description: "Students can answer and reply again.",
    submit: "Unlock discussion",
    icon: LockOpen,
  },
};

/** A moderator action with a required reason, which is kept in the audit log. */
export function ModerateButton({
  kind,
  targetType,
  targetId,
  subject,
  from = "page",
}: {
  kind: ModerationKind;
  targetType: ContentType;
  targetId: string;
  /** e.g. "this answer by Lena Sample". */
  subject: string;
  from?: "page" | "queue";
}) {
  const copy = COPY[kind];
  const Icon = copy.icon;
  const [open, setOpen] = useState(false);
  const [state, formAction, saving] = useActionState(
    async (previous: ActionFormState, formData: FormData) => {
      const result = await moderateAction(kind, targetType, targetId, from, previous, formData);
      if (result.status === "success") setOpen(false);
      return result;
    },
    initialActionFormState,
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant={kind === "hide" ? "ghost" : "outline"}
          className={kind === "hide" ? "text-destructive" : undefined}
        >
          <Icon data-icon="inline-start" aria-hidden />
          {copy.label}
          <span className="sr-only"> {subject}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {copy.title} {subject}?
          </DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <form action={formAction} noValidate className="flex flex-col gap-5">
          <FormAlert state={state.status === "success" ? { status: "idle" } : state} />
          <TextareaField
            name="note"
            label="Reason"
            description="Kept in the audit log. When you hide something, its author sees this reason."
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
              variant={kind === "hide" ? "destructive" : "default"}
              disabled={saving}
            >
              {saving ? "Saving…" : copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
