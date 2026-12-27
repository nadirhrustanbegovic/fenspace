import { useState, type FormEvent } from "react";
import { sendJson } from "../api.ts";
import { noteFileUrl } from "../paths.ts";
import type { FieldErrors, NoteView } from "../types.ts";
import FormField, { describedBy } from "./FormField.tsx";
import Icon from "./Icon.tsx";
import Lines from "./Lines.tsx";
import NoteMeta from "./NoteMeta.tsx";
import SafetyActions from "./SafetyActions.tsx";
import VoteButton from "./VoteButton.tsx";
import styles from "./NoteItem.module.css";

export const NOTE_TITLE_MAX_LENGTH = 120;
export const NOTE_DESCRIPTION_MAX_LENGTH = 1000;

/**
 * One note in a week's list. Authors can edit the title and description of their own notes
 * or remove them; the server checks again that the note is theirs. Others can report it, and
 * moderators hide it.
 */
export default function NoteItem({
  note: initialNote,
  isTop,
  onRemoved,
}: {
  note: NoteView;
  isTop: boolean;
  /** After the note was removed or hidden, with the message to show. */
  onRemoved: (notice: string) => void;
}) {
  const [note, setNote] = useState(initialNote);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(note.title);
  const [description, setDescription] = useState(note.description ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const headingId = `note-${note.id}-title`;
  const titleId = `note-${note.id}-edit-title`;
  const descriptionId = `note-${note.id}-edit-description`;

  function startEditing() {
    setTitle(note.title);
    setDescription(note.description ?? "");
    setErrors({});
    setFormError(null);
    setEditing(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (title.trim().length < 3) {
      setErrors({
        title: title.trim() === "" ? "Give your notes a title." : "Use at least 3 characters.",
      });
      document.getElementById(titleId)?.focus();
      return;
    }
    setSaving(true);
    const result = await sendJson<{ note: NoteView }>("PATCH", `/api/notes/${note.id}`, {
      title: title,
      description: description,
    });
    setSaving(false);
    if (result.ok) {
      setNote(result.data.note);
      setEditing(false);
      return;
    }
    setErrors(result.fields);
    setFormError(result.error);
  }

  async function remove() {
    // confirm() as in R3 27: removing can't be undone.
    const sure = window.confirm(
      `Remove “${note.title}”? The note and its file will be removed for everyone, together with its votes. This can't be undone.`,
    );
    if (!sure) {
      return;
    }
    setRemoving(true);
    setRemoveError(null);
    const result = await sendJson<{ status: string }>("DELETE", `/api/notes/${note.id}`);
    setRemoving(false);
    if (result.ok) {
      onRemoved("Your note was removed.");
    } else {
      setRemoveError(result.error);
    }
  }

  return (
    <article
      id={`note-${note.id}`}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={`card ${styles.note}`}
    >
      {isTop || note.isOwn ? (
        <p className={styles.badges}>
          {isTop ? <span className="badge">Top note</span> : null}
          {note.isOwn ? <span className="badge badge-outline">Your note</span> : null}
        </p>
      ) : null}

      {editing ? (
        <form onSubmit={save} noValidate className={styles.editForm}>
          <h3 id={headingId} className="visually-hidden">
            Edit “{note.title}”
          </h3>
          {formError ? (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          ) : null}
          <FormField id={titleId} label="Title" error={errors.title}>
            <input
              id={titleId}
              className="input"
              value={title}
              maxLength={NOTE_TITLE_MAX_LENGTH}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={describedBy(titleId, false, errors.title)}
              onChange={(event) => setTitle(event.target.value)}
            />
          </FormField>
          <FormField
            id={descriptionId}
            label="Description (optional)"
            hint="To replace the file, remove this note and upload a new one."
            error={errors.description}
          >
            <textarea
              id={descriptionId}
              className="input"
              rows={4}
              value={description}
              maxLength={NOTE_DESCRIPTION_MAX_LENGTH}
              aria-invalid={errors.description ? true : undefined}
              aria-describedby={describedBy(descriptionId, true, errors.description)}
              onChange={(event) => setDescription(event.target.value)}
            />
          </FormField>
          <div className="button-row">
            <button type="submit" className="button button-small" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              className="button button-outline button-small"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h3 id={headingId} className={styles.title}>
            {note.title}
          </h3>
          {note.description ? (
            <p className={styles.description}>
              <Lines text={note.description} />
            </p>
          ) : null}
          <NoteMeta note={note} />
        </>
      )}

      <div className={`button-row ${styles.actions}`}>
        <VoteButton
          voteUrl={`/api/notes/${note.id}/vote`}
          subject={`“${note.title}”`}
          voteCount={note.voteCount}
          voted={note.viewerHasVoted}
          canVote={note.canVote}
          isOwn={note.isOwn}
        />
        <a
          href={noteFileUrl(note.id)}
          target="_blank"
          rel="noopener"
          className="button button-outline button-small"
        >
          <Icon name="eye" size={16} /> Preview
          <span className="visually-hidden"> “{note.title}” (opens in a new tab)</span>
        </a>
        <a
          href={noteFileUrl(note.id, true)}
          download={note.fileName}
          className="button button-ghost button-small"
        >
          <Icon name="download" size={16} /> Download
          <span className="visually-hidden"> “{note.title}”</span>
        </a>
        {note.isOwn && !editing ? (
          <>
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={startEditing}
            >
              <Icon name="pencil" size={16} /> Edit
              <span className="visually-hidden"> “{note.title}”</span>
            </button>
            <button
              type="button"
              className="button button-danger button-small"
              disabled={removing}
              onClick={remove}
            >
              <Icon name="trash-2" size={16} /> {removing ? "Removing…" : "Remove"}
              <span className="visually-hidden"> “{note.title}”</span>
            </button>
          </>
        ) : null}
        {!editing ? (
          <SafetyActions
            type="note"
            id={note.id}
            subject={`“${note.title}”`}
            flags={note}
            onHidden={onRemoved}
          />
        ) : null}
      </div>
      {removeError ? (
        <p role="alert" className="form-error">
          {removeError}
        </p>
      ) : null}
    </article>
  );
}
