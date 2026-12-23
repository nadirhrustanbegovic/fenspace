import { ExternalLink, FileDown, Lock } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { ContentPreview } from "@/server/services/moderation-service";

/** A reported or hidden item as moderators see it. */
export function ContentPreviewCard({ preview }: { preview: ContentPreview }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">{preview.typeLabel}</Badge>
        <span>{preview.courseCode}</span>
        <span aria-hidden>·</span>
        <span>
          by{" "}
          {preview.authorProfileHref ? (
            <Link
              href={preview.authorProfileHref}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {preview.authorName}
            </Link>
          ) : (
            <span className="font-medium text-foreground">{preview.authorName}</span>
          )}
        </span>
        {preview.visibility === "removed" ? (
          <Badge variant="outline">Removed by its author</Badge>
        ) : null}
        {preview.locked ? (
          <Badge variant="outline">
            <Lock aria-hidden />
            Locked
          </Badge>
        ) : null}
      </p>
      <p className="font-medium break-words text-foreground">
        {preview.targetType === "answer" || preview.targetType === "reply" ? (
          <span className="font-normal text-muted-foreground">On “{preview.title}”</span>
        ) : (
          preview.title
        )}
      </p>
      {preview.text ? (
        <p className="rounded-lg bg-muted/60 p-3 text-sm break-words whitespace-pre-line text-foreground">
          {preview.text}
        </p>
      ) : null}
      {preview.href || preview.fileUrl ? (
        <p className="flex flex-wrap gap-4 text-sm">
          {preview.href ? (
            <Link
              href={preview.href}
              className="inline-flex items-center gap-1 font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              <ExternalLink className="size-4" aria-hidden />
              View in context
            </Link>
          ) : null}
          {preview.fileUrl ? (
            <a
              href={preview.fileUrl}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1 font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              <FileDown className="size-4" aria-hidden />
              Open the file
            </a>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
