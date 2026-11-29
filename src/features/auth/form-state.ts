/** State returned by auth Server Actions to forms that use `useActionState`. */
export type FormState =
  | { status: "idle" }
  | {
      status: "error";
      /** Form-level message (validation summary, rate limit, invalid link, ...). */
      message: string | null;
      fieldErrors: Record<string, string[] | undefined>;
      /** Submitted values, echoed back so fields keep their content after an error. */
      values: Record<string, string>;
    };

export const initialFormState: FormState = { status: "idle" };

export function fieldError(state: FormState, name: string): string | undefined {
  return state.status === "error" ? state.fieldErrors[name]?.[0] : undefined;
}

export function fieldValue(state: FormState, name: string): string | undefined {
  return state.status === "error" ? state.values[name] : undefined;
}
