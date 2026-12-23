"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckboxField } from "@/components/forms/checkbox-field";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { DISPLAY_NAME_MAX_LENGTH } from "@/domain/auth-schemas";
import type { ProgramGroup } from "@/domain/catalog";
import { YEAR_OF_STUDY_OPTIONS } from "@/domain/identity";
import { registerAction } from "./actions";
import { fieldError, fieldValue, initialFormState } from "./form-state";

export function RegisterForm({
  programGroups,
  emailDomain,
}: {
  programGroups: ProgramGroup[];
  emailDomain: string;
}) {
  const [state, formAction, pending] = useActionState(registerAction, initialFormState);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <FormAlert state={state} />
      <FieldGroup>
        <TextField
          name="displayName"
          label="Display name"
          autoComplete="nickname"
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          defaultValue={fieldValue(state, "displayName")}
          error={fieldError(state, "displayName")}
          description="Shown next to your notes, questions and answers."
          required
        />
        <TextField
          name="email"
          label="IUS student email"
          type="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          placeholder={`name.surname@${emailDomain}`}
          defaultValue={fieldValue(state, "email")}
          error={fieldError(state, "email")}
          description={
            <>Must end with @{emailDomain}. Other students never see your email address.</>
          }
          required
        />
        <SelectField
          name="programId"
          label="Study program"
          defaultValue={fieldValue(state, "programId") ?? ""}
          error={fieldError(state, "programId")}
          required
        >
          <NativeSelectOption value="" disabled>
            Choose your program
          </NativeSelectOption>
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
          defaultValue={fieldValue(state, "yearOfStudy") ?? ""}
          error={fieldError(state, "yearOfStudy")}
        >
          <NativeSelectOption value="">Prefer not to say</NativeSelectOption>
          {YEAR_OF_STUDY_OPTIONS.map((option) => (
            <NativeSelectOption key={option.value} value={String(option.value)}>
              {option.label}
            </NativeSelectOption>
          ))}
        </SelectField>
        <CheckboxField
          name="acceptGuidelines"
          defaultChecked={fieldValue(state, "acceptGuidelines") === "on"}
          error={fieldError(state, "acceptGuidelines")}
        >
          <span>
            I agree to follow the{" "}
            <Link
              href="/guidelines"
              target="_blank"
              rel="noopener"
              className="font-medium text-primary-strong underline underline-offset-4"
            >
              community guidelines
            </Link>
            , including only sharing material I&apos;m allowed to share.
          </span>
        </CheckboxField>
      </FieldGroup>
      <Button type="submit" size="lg" className="h-10" disabled={pending}>
        {pending ? "Sending confirmation link…" : "Create account"}
      </Button>
    </form>
  );
}
