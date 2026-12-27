import type { ContentType, SafetyFlags } from "../types.ts";
import ModerationAction, { moderate } from "./ModerationAction.tsx";
import ReportButton from "./ReportButton.tsx";

const HIDDEN_NOTICES: Record<ContentType, string> = {
  note: "The note was hidden.",
  question: "The question was hidden.",
  answer: "The answer was hidden, together with its replies.",
  reply: "The reply was hidden.",
};

/**
 * "Report" for students, "Hide" for moderators, nothing on your own posts. Which one shows
 * comes from the server's flags; the server checks again when the button is used.
 */
export default function SafetyActions({
  type,
  id,
  subject,
  flags,
  onHidden,
}: {
  type: ContentType;
  id: number;
  /** "the answer by Lena", for the form title and screen readers. */
  subject: string;
  flags: SafetyFlags;
  onHidden: (notice: string) => void;
}) {
  if (flags.canHide) {
    return (
      <ModerationAction
        id={`hide-${type}-${id}`}
        label="Hide"
        subject={` ${subject}`}
        icon="eye-off"
        reasonLabel={`Why are you hiding ${subject}?`}
        hint="The author sees this reason on their profile. It is also kept in the audit log."
        submitLabel="Hide post"
        busyLabel="Hiding…"
        danger
        onSubmit={(reason) => moderate(type, id, "hide", reason)}
        onDone={() =>
          onHidden(`${HIDDEN_NOTICES[type]} You can restore it from the moderation queue.`)
        }
      />
    );
  }
  if (flags.canReport || flags.reported) {
    return <ReportButton type={type} id={id} subject={subject} reported={flags.reported} />;
  }
  return null;
}
