"use client";

import { useActionState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { MAX_ADMIN_WEEKS } from "@/domain/catalog-admin";
import {
  actionFieldError,
  actionFieldValue,
  initialActionFormState,
} from "@/features/forms/form-state";
import { SavedStatus } from "./action-dialog";
import { createOfferingAction, setOfferingInstructorAction, updatePeriodAction } from "./actions";

/** Dates and number of teaching weeks of one semester. */
export function PeriodForm({
  period,
}: {
  period: { id: string; label: string; startsOn: string; endsOn: string; weekCount: number };
}) {
  const [state, formAction, saving] = useActionState(
    updatePeriodAction.bind(null, period.id),
    initialActionFormState,
  );
  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormAlert state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          name="startsOn"
          label="First day"
          type="date"
          defaultValue={actionFieldValue(state, "startsOn") ?? period.startsOn}
          error={actionFieldError(state, "startsOn")}
          required
        />
        <TextField
          name="endsOn"
          label="Last day"
          type="date"
          defaultValue={actionFieldValue(state, "endsOn") ?? period.endsOn}
          error={actionFieldError(state, "endsOn")}
          required
        />
        <TextField
          name="weekCount"
          label="Teaching weeks"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_ADMIN_WEEKS}
          defaultValue={actionFieldValue(state, "weekCount") ?? String(period.weekCount)}
          error={actionFieldError(state, "weekCount")}
          required
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={saving}>
          {saving ? "Saving…" : "Save"}
          <span className="sr-only"> {period.label}</span>
        </Button>
        <SavedStatus state={state} />
      </div>
    </form>
  );
}

function InstructorOptions({ instructors }: { instructors: { id: string; name: string }[] }) {
  return (
    <>
      <NativeSelectOption value="">No professor listed</NativeSelectOption>
      {instructors.map((instructor) => (
        <NativeSelectOption key={instructor.id} value={instructor.id}>
          {instructor.name}
        </NativeSelectOption>
      ))}
    </>
  );
}

/** The professor of one offering, chosen from the team database's professors. */
export function OfferingInstructorForm({
  offeringId,
  periodLabel,
  instructorId,
  instructors,
}: {
  offeringId: string;
  periodLabel: string;
  instructorId: string | null;
  instructors: { id: string; name: string }[];
}) {
  const [state, formAction, saving] = useActionState(
    setOfferingInstructorAction.bind(null, offeringId),
    initialActionFormState,
  );
  return (
    <form action={formAction} noValidate className="flex flex-col gap-3">
      <FormAlert state={state} />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <SelectField
          name="instructorId"
          label={`Professor, ${periodLabel}`}
          defaultValue={actionFieldValue(state, "instructorId") ?? instructorId ?? ""}
          error={actionFieldError(state, "instructorId")}
        >
          <InstructorOptions instructors={instructors} />
        </SelectField>
        <Button type="submit" variant="outline" className="h-9" disabled={saving}>
          {saving ? "Saving…" : "Save professor"}
        </Button>
      </div>
      <SavedStatus state={state} />
    </form>
  );
}

/** Adds the course to a semester it isn't offered in yet. */
export function CreateOfferingForm({
  courseId,
  periods,
  instructors,
}: {
  courseId: string;
  periods: { id: string; label: string }[];
  instructors: { id: string; name: string }[];
}) {
  const [state, formAction, saving] = useActionState(
    createOfferingAction.bind(null, courseId),
    initialActionFormState,
  );
  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormAlert state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="periodId"
          label="Semester"
          defaultValue={actionFieldValue(state, "periodId") ?? periods[0]?.id ?? ""}
          error={actionFieldError(state, "periodId")}
          required
        >
          {periods.map((period) => (
            <NativeSelectOption key={period.id} value={period.id}>
              {period.label}
            </NativeSelectOption>
          ))}
        </SelectField>
        <SelectField
          name="instructorId"
          label="Professor"
          defaultValue={actionFieldValue(state, "instructorId") ?? ""}
          error={actionFieldError(state, "instructorId")}
        >
          <InstructorOptions instructors={instructors} />
        </SelectField>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Adding…" : "Add offering"}
        </Button>
        <SavedStatus state={state} />
      </div>
    </form>
  );
}
