"use client";

import { CircleCheck } from "lucide-react";
import { useActionState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import type { ProgramGroup } from "@/domain/catalog";
import { YEAR_OF_STUDY_OPTIONS } from "@/domain/identity";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
} from "@/features/forms/form-state";
import { updateProfileAction } from "./actions";

/** Program and year of study. The display name is corrected by an admin on request. */
export function ProfileForm({
  programGroups,
  programId,
  yearOfStudy,
}: {
  programGroups: ProgramGroup[];
  programId: string;
  yearOfStudy: number | null;
}) {
  const [state, formAction, saving] = useActionState(updateProfileAction, initialActionFormState);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormAlert state={state} />
      <FieldGroup className="grid gap-5 sm:grid-cols-2">
        <SelectField
          name="programId"
          label="Study program"
          defaultValue={actionFieldValue(state, "programId") ?? programId}
          error={actionFieldError(state, "programId")}
          required
        >
          {programGroups.map((group) => (
            <NativeSelectOptGroup key={group.facultyId} label={group.facultyName}>
              {group.programs.map((program) => (
                <NativeSelectOption key={program.id} value={program.id}>
                  {program.name}
                </NativeSelectOption>
              ))}
            </NativeSelectOptGroup>
          ))}
        </SelectField>
        <SelectField
          name="yearOfStudy"
          label="Year of study (optional)"
          defaultValue={actionFieldValue(state, "yearOfStudy") ?? String(yearOfStudy ?? "")}
          error={actionFieldError(state, "yearOfStudy")}
        >
          <NativeSelectOption value="">Prefer not to say</NativeSelectOption>
          {YEAR_OF_STUDY_OPTIONS.map((option) => (
            <NativeSelectOption key={option.value} value={String(option.value)}>
              {option.label}
            </NativeSelectOption>
          ))}
        </SelectField>
      </FieldGroup>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
        {state.status === "success" ? (
          <p role="status" className="flex items-center gap-1.5 text-sm text-primary-strong">
            <CircleCheck className="size-4" aria-hidden />
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
