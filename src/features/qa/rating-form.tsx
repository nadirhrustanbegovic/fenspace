"use client";

import { CircleCheck } from "lucide-react";
import { useActionState, useId, useState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { DIFFICULTY_LABELS } from "@/domain/ratings";
import {
  actionFieldError,
  initialActionFormState,
  type ActionFormState,
} from "@/features/forms/form-state";
import { cn } from "@/lib/utils";

/** Rate one semester's difficulty per instructor. Submitting again replaces the rating. */
export function RatingForm({
  periodLabel,
  instructors,
  action,
}: {
  periodLabel: string;
  instructors: { id: string; name: string; yourScore: number | null }[];
  action: (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionFormState);
  const [instructorId, setInstructorId] = useState(instructors[0]?.id ?? "");
  const selected = instructors.find((item) => item.id === instructorId);
  const id = useId();

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormAlert state={state} />
      {state.status === "success" ? (
        <Alert>
          <CircleCheck aria-hidden className="text-success" />
          <AlertTitle>{state.message}</AlertTitle>
        </Alert>
      ) : null}

      {instructors.length > 1 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Instructor</legend>
          <div className="flex flex-wrap gap-2">
            {instructors.map((instructor) => (
              <label
                key={instructor.id}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-checked:border-primary-strong has-checked:bg-accent",
                )}
              >
                <input
                  type="radio"
                  name="instructorId"
                  value={instructor.id}
                  checked={instructorId === instructor.id}
                  onChange={() => setInstructorId(instructor.id)}
                  className="accent-primary"
                />
                {instructor.name}
              </label>
            ))}
          </div>
          {actionFieldError(state, "instructorId") ? (
            <FieldError>{actionFieldError(state, "instructorId")}</FieldError>
          ) : null}
        </fieldset>
      ) : (
        <input type="hidden" name="instructorId" value={instructorId} />
      )}

      {/* Keyed by instructor so the saved score is preselected for each one. */}
      <fieldset key={instructorId} className="flex flex-col gap-2" aria-describedby={`${id}-hint`}>
        <legend className="mb-1 text-sm font-medium">
          How difficult was this course in {periodLabel}
          {selected && instructors.length > 1 ? ` with ${selected.name}` : ""}?
        </legend>
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((score) => (
            <label
              key={score}
              className="relative flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-1 py-2 text-center text-xs has-checked:border-primary-strong has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              {/* Transparent radio covering the whole option: native keyboard and pointer behaviour. */}
              <input
                type="radio"
                name="score"
                value={score}
                defaultChecked={selected?.yourScore === score}
                className="absolute inset-0 size-full cursor-pointer appearance-none rounded-lg opacity-0 focus-visible:outline-none"
              />
              <span className="text-lg font-semibold text-brand-ink" aria-hidden>
                {score}
              </span>
              <span>{DIFFICULTY_LABELS[score]}</span>
            </label>
          ))}
        </div>
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          1 = very easy, 5 = very difficult.{" "}
          {selected?.yourScore
            ? `Your current rating: ${selected.yourScore}. Choosing again replaces it.`
            : "You can change your rating later."}
        </p>
        {actionFieldError(state, "score") ? (
          <FieldError>{actionFieldError(state, "score")}</FieldError>
        ) : null}
      </fieldset>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : selected?.yourScore ? "Update my rating" : "Submit rating"}
        </Button>
      </div>
    </form>
  );
}
