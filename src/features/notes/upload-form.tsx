"use client";

import { CircleAlert, FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import { CheckboxField } from "@/components/forms/checkbox-field";
import { SelectField } from "@/components/forms/select-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelectOption } from "@/components/ui/native-select";
import {
  claimsToBePdf,
  formatFileSize,
  MAX_NOTE_FILE_BYTES,
  NOTE_FILE_ACCEPT,
} from "@/domain/files";
import { NOTE_DESCRIPTION_MAX_LENGTH, NOTE_TITLE_MAX_LENGTH } from "@/domain/notes";

type FieldErrors = Record<string, string[] | undefined>;

/**
 * Uploads with XMLHttpRequest so the student sees real progress. The browser checks are
 * only for quick feedback; the server validates everything again, including the content.
 */
export function UploadForm({
  offeringId,
  weeks,
  defaultWeek,
  cancelHref,
}: {
  offeringId: string;
  weeks: { weekNumber: number; label: string }[];
  defaultWeek?: number;
  cancelHref: string;
}) {
  const router = useRouter();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [fileSummary, setFileSummary] = useState<string | null>(null);
  const uploading = progress !== null;

  function checkFile(file: File | undefined): string | null {
    if (!file || file.size === 0) return "Choose a PDF file to upload.";
    if (!claimsToBePdf(file.name, file.type)) return "Only PDF files can be uploaded for now.";
    if (file.size > MAX_NOTE_FILE_BYTES) {
      return `The file is larger than ${formatFileSize(MAX_NOTE_FILE_BYTES)}.`;
    }
    return null;
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const error = file ? checkFile(file) : null;
    setFieldErrors((current) => ({ ...current, file: error ? [error] : undefined }));
    setFileSummary(file && !error ? `${file.name} · ${formatFileSize(file.size)}` : null);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    const fileError = checkFile(file instanceof File ? file : undefined);
    if (fileError) {
      setFieldErrors({ file: [fileError] });
      setMessage("Please check the highlighted fields.");
      return;
    }

    setMessage(null);
    setFieldErrors({});
    setProgress(0);

    const request = new XMLHttpRequest();
    request.open("POST", "/api/notes");
    request.responseType = "json";
    request.upload.onprogress = (progressEvent) => {
      if (progressEvent.lengthComputable) {
        setProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
      }
    };
    request.onload = () => {
      const body = (request.response ?? {}) as {
        error?: string;
        fieldErrors?: FieldErrors;
        redirectTo?: string;
      };
      if (request.status === 201 && body.redirectTo) {
        setProgress(100);
        router.push(body.redirectTo);
        return;
      }
      setProgress(null);
      setMessage(body.error ?? "The upload failed. Please try again.");
      setFieldErrors(body.fieldErrors ?? {});
    };
    request.onerror = () => {
      setProgress(null);
      setMessage("The upload failed. Check your connection and try again.");
    };
    request.send(data);
  }

  const fileId = `file-${useId()}`;
  const error = (name: string) => fieldErrors[name]?.[0];
  const fileErrorId = error("file") ? `${fileId}-error` : undefined;

  return (
    <form
      action="/api/notes"
      method="post"
      encType="multipart/form-data"
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-6"
    >
      {message ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertTitle>{message}</AlertTitle>
        </Alert>
      ) : null}
      <input type="hidden" name="offeringId" value={offeringId} />

      <FieldGroup>
        <SelectField
          name="weekNumber"
          label="Week"
          defaultValue={defaultWeek ? String(defaultWeek) : ""}
          error={error("weekNumber")}
          required
        >
          <NativeSelectOption value="" disabled>
            Choose a week
          </NativeSelectOption>
          {weeks.map((week) => (
            <NativeSelectOption key={week.weekNumber} value={String(week.weekNumber)}>
              {week.label}
            </NativeSelectOption>
          ))}
        </SelectField>
        <TextField
          name="title"
          label="Title"
          maxLength={NOTE_TITLE_MAX_LENGTH}
          placeholder="e.g. Lecture summary with worked examples"
          error={error("title")}
          required
        />
        <TextareaField
          name="description"
          label="Description (optional)"
          rows={3}
          maxLength={NOTE_DESCRIPTION_MAX_LENGTH}
          description="What's covered, and anything that helps others decide if it's useful."
          error={error("description")}
        />
        <Field data-invalid={error("file") ? true : undefined}>
          <FieldLabel htmlFor={fileId}>PDF file</FieldLabel>
          <Input
            id={fileId}
            name="file"
            type="file"
            accept={NOTE_FILE_ACCEPT}
            onChange={onFileChange}
            aria-invalid={error("file") ? true : undefined}
            aria-describedby={[`${fileId}-description`, fileErrorId].filter(Boolean).join(" ")}
            className="h-auto py-2"
            required
          />
          <FieldDescription id={`${fileId}-description`}>
            {fileSummary ? (
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <FileText className="size-4 text-primary-strong" aria-hidden />
                {fileSummary}
              </span>
            ) : (
              `PDF only, up to ${formatFileSize(MAX_NOTE_FILE_BYTES)}.`
            )}
          </FieldDescription>
          {error("file") ? <FieldError id={fileErrorId}>{error("file")}</FieldError> : null}
        </Field>
        <CheckboxField name="confirmRights" error={error("confirmRights")}>
          I wrote these notes or have permission to share them, and they don&apos;t contain answers
          to assessments that are still open.
        </CheckboxField>
      </FieldGroup>

      {uploading ? (
        <div className="flex flex-col gap-1.5">
          <div
            role="progressbar"
            aria-label="Upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress ?? 0}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${progress ?? 0}%` }}
            />
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {progress === 100 ? "Checking your file…" : `Uploading… ${progress ?? 0}%`}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" className="h-10" disabled={uploading}>
          {uploading ? "Uploading…" : "Upload notes"}
        </Button>
        <Button asChild variant="outline" size="lg" className="h-10">
          <Link href={cancelHref}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
