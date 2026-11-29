"use client";

import { Pencil } from "lucide-react";
import { useActionState, useState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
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
import { FieldGroup } from "@/components/ui/field";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";

interface FieldConfig {
  label: string;
  defaultValue: string;
  maxLength: number;
}

/** Edit dialog for the viewer's own question, answer or reply (the server re-checks). */
export function EditContentDialog({
  dialogTitle,
  triggerLabel = "Edit",
  title,
  body,
  action,
}: {
  dialogTitle: string;
  triggerLabel?: string;
  title?: FieldConfig;
  body: FieldConfig & { rows?: number };
  action: (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;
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
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost">
          <Pencil data-icon="inline-start" aria-hidden />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>Changes are visible to everyone right away.</DialogDescription>
        </DialogHeader>
        <form action={formAction} noValidate className="flex flex-col gap-5">
          <FormAlert state={state.status === "success" ? { status: "idle" } : state} />
          <FieldGroup>
            {title ? (
              <TextField
                name="title"
                label={title.label}
                maxLength={title.maxLength}
                defaultValue={actionFieldValue(state, "title") ?? title.defaultValue}
                error={actionFieldError(state, "title")}
                required
              />
            ) : null}
            <TextareaField
              name="body"
              label={body.label}
              rows={body.rows ?? 5}
              maxLength={body.maxLength}
              defaultValue={actionFieldValue(state, "body") ?? body.defaultValue}
              error={actionFieldError(state, "body")}
            />
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
