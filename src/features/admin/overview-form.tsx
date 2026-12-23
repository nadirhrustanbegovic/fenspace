"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { NativeSelectOption } from "@/components/ui/native-select";
import {
  OVERVIEW_FORM_SECTIONS,
  OVERVIEW_SOURCE_NOTE_MAX_LENGTH,
  OVERVIEW_TEXT_MAX_LENGTH,
  type OverviewFormValues,
  type OverviewKind,
} from "@/domain/catalog-admin";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
} from "@/features/forms/form-state";
import { saveOverviewAction } from "./actions";

const HINTS: Record<OverviewKind, string> = {
  assessment: "One component per line with its weight, like “Midterm: 30”. Up to 100% in total.",
  attendance: "The attendance rules, in a sentence or two.",
  resources: "One book, site or tool per line.",
  advice: "What helps students do well in this course.",
};

/** The course overview students see on the Q&A tab. Leave a section empty to hide it. */
export function OverviewForm({
  offeringId,
  values,
  backHref,
}: {
  offeringId: string;
  values: OverviewFormValues;
  backHref: string;
}) {
  const [state, formAction, saving] = useActionState(
    saveOverviewAction.bind(null, offeringId),
    initialActionFormState,
  );
  const value = (key: keyof OverviewFormValues) => actionFieldValue(state, key) ?? values[key];

  return (
    <form action={formAction} noValidate className="flex flex-col gap-8">
      <FormAlert state={state} />
      {OVERVIEW_FORM_SECTIONS.map(({ kind, label }) => (
        <fieldset
          key={kind}
          className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm"
        >
          <legend className="px-1 text-base font-semibold text-foreground">{label}</legend>
          <TextareaField
            name={`${kind}Content`}
            label={label}
            description={HINTS[kind]}
            rows={kind === "assessment" || kind === "resources" ? 5 : 3}
            maxLength={OVERVIEW_TEXT_MAX_LENGTH}
            defaultValue={value(`${kind}Content`)}
            error={actionFieldError(state, `${kind}Content`)}
          />
          <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_1fr]">
            <SelectField
              name={`${kind}Source`}
              label="Source"
              defaultValue={value(`${kind}Source`)}
            >
              <NativeSelectOption value="official">
                Official (syllabus, professor)
              </NativeSelectOption>
              <NativeSelectOption value="student">Reported by students</NativeSelectOption>
            </SelectField>
            <TextField
              name={`${kind}Note`}
              label="Where it comes from"
              placeholder="e.g. Course syllabus, Fall 2026/27"
              maxLength={OVERVIEW_SOURCE_NOTE_MAX_LENGTH}
              defaultValue={value(`${kind}Note`)}
              error={actionFieldError(state, `${kind}Note`)}
            />
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save overview"}
        </Button>
        <Button asChild variant="outline">
          <Link href={backHref}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
