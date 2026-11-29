import type { FormState } from "@/features/auth/form-state";

/** State returned by content Server Actions (notes, questions, answers, replies, ratings). */
export type ActionFormState = FormState | { status: "success"; message?: string };

export const initialActionFormState: ActionFormState = { status: "idle" };

export function actionFieldError(state: ActionFormState, name: string): string | undefined {
  return state.status === "error" ? state.fieldErrors[name]?.[0] : undefined;
}

export function actionFieldValue(state: ActionFormState, name: string): string | undefined {
  return state.status === "error" ? state.values[name] : undefined;
}

/** Result of simple button actions (remove, accept, promote). */
export type SimpleActionResult = { ok: true } | { ok: false; message: string };
