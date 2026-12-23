import type { ContentType } from "@/domain/moderation";
import { ModerateButton } from "./moderate-button";
import { ReportButton } from "./report-button";

/** Report (students) or Hide (moderators) for one piece of content. */
export function SafetyActions({
  targetType,
  targetId,
  subject,
  canReport,
  viewerReported,
  canModerate,
}: {
  targetType: ContentType;
  targetId: string;
  subject: string;
  canReport: boolean;
  viewerReported: boolean;
  canModerate: boolean;
}) {
  if (canModerate) {
    return (
      <ModerateButton kind="hide" targetType={targetType} targetId={targetId} subject={subject} />
    );
  }
  if (canReport) {
    return (
      <ReportButton
        targetType={targetType}
        targetId={targetId}
        subject={subject}
        reported={viewerReported}
      />
    );
  }
  return null;
}
