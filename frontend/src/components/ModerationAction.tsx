import { useState } from "react";
import { postJson, type ApiResult } from "../api.ts";
import { MODERATION_REASON_MAX_LENGTH, MODERATION_REASON_MIN_LENGTH } from "../labels.ts";
import Icon from "./Icon.tsx";
import TextEditForm from "./TextEditForm.tsx";
import styles from "./SafetyActions.module.css";

type ModerationActionProps = {
  /** Unique on the page; also the id of the reason box. */
  id: string;
  /** The button, such as "Hide" or "Lock discussion". */
  label: string;
  /** Read after the label by screen readers: " the answer by Lena". */
  subject: string;
  icon: string;
  /** The label of the reason box, such as "Why are you hiding this post?". */
  reasonLabel: string;
  hint: string;
  submitLabel: string;
  busyLabel: string;
  danger?: boolean;
  /** Sends the reason; the server checks the permission and the reason again. */
  onSubmit: (reason: string) => Promise<ApiResult<unknown>>;
  onDone: () => void;
};

/**
 * A moderator or admin action that needs a short reason, which goes into the audit log. The
 * reason box opens in place, like editing an answer, because the course has no dialogs.
 */
export default function ModerationAction({
  id,
  label,
  subject,
  icon,
  reasonLabel,
  hint,
  submitLabel,
  busyLabel,
  danger = false,
  onSubmit,
  onDone,
}: ModerationActionProps) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        className={`button button-small ${danger ? "button-danger" : "button-outline"}`}
        onClick={() => setOpen(true)}
      >
        <Icon name={icon} size={16} /> {label}
        <span className="visually-hidden">{subject}</span>
      </button>
    );
  }
  return (
    <div className={styles.panel}>
      <TextEditForm
        id={id}
        label={reasonLabel}
        hint={hint}
        initial=""
        minLength={MODERATION_REASON_MIN_LENGTH}
        maxLength={MODERATION_REASON_MAX_LENGTH}
        emptyMessage="Give a short reason."
        submitLabel={submitLabel}
        busyLabel={busyLabel}
        rows={2}
        field="reason"
        submitClassName={danger ? `button-danger ${styles.dangerSubmit}` : ""}
        onSubmit={onSubmit}
        onDone={() => {
          setOpen(false);
          onDone();
        }}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

/** POST /api/moderation/note/12/hide (or restore, dismiss) with the reason. */
export function moderate(type: string, id: number, action: string, reason: string) {
  return postJson<{ status: string }>(`/api/moderation/${type}/${id}/${action}`, {
    reason: reason,
  });
}
