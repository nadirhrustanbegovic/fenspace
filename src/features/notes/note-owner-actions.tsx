"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { NOTE_DESCRIPTION_MAX_LENGTH, NOTE_TITLE_MAX_LENGTH } from "@/domain/notes";
import { removeNoteAction, updateNoteAction } from "./actions";
import {
  actionFieldError as noteFieldError,
  actionFieldValue as noteFieldValue,
  initialActionFormState as initialNoteFormState,
  type ActionFormState as NoteFormState,
} from "@/features/forms/form-state";

/** Edit and remove controls, shown only on the viewer's own notes (the server re-checks). */
export function NoteOwnerActions({
  noteId,
  title,
  description,
}: {
  noteId: string;
  title: string;
  description: string | null;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removing, startRemove] = useTransition();
  const [state, formAction, saving] = useActionState(
    async (previous: NoteFormState, formData: FormData) => {
      const result = await updateNoteAction(noteId, previous, formData);
      if (result.status === "success") setEditOpen(false);
      return result;
    },
    initialNoteFormState,
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogTrigger asChild>
          <Button type="button" size="sm" variant="ghost">
            <Pencil data-icon="inline-start" aria-hidden />
            Edit
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit your note</DialogTitle>
            <DialogDescription>
              You can change the title and description. To replace the file, remove this note and
              upload a new one.
            </DialogDescription>
          </DialogHeader>
          <form action={formAction} noValidate className="flex flex-col gap-5">
            <FormAlert state={state.status === "success" ? { status: "idle" } : state} />
            <FieldGroup>
              <TextField
                name="title"
                label="Title"
                maxLength={NOTE_TITLE_MAX_LENGTH}
                defaultValue={noteFieldValue(state, "title") ?? title}
                error={noteFieldError(state, "title")}
                required
              />
              <TextareaField
                name="description"
                label="Description (optional)"
                rows={4}
                maxLength={NOTE_DESCRIPTION_MAX_LENGTH}
                defaultValue={noteFieldValue(state, "description") ?? description ?? ""}
                error={noteFieldError(state, "description")}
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

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-destructive"
            disabled={removing}
          >
            <Trash2 data-icon="inline-start" aria-hidden />
            {removing ? "Removing…" : "Remove"}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The note and its file will be removed for everyone, together with its votes. This
              can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep note</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                startRemove(async () => {
                  setRemoveError(null);
                  const result = await removeNoteAction(noteId);
                  if (!result.ok) setRemoveError(result.message);
                })
              }
            >
              Remove note
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {removeError ? (
        <span role="alert" className="text-xs text-destructive">
          {removeError}
        </span>
      ) : null}
    </div>
  );
}
