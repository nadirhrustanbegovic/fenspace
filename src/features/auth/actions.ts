"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "@/server/auth/session";
import { services } from "@/server/container";
import type { AuthFormError } from "@/server/services/auth-service";
import type { FormState } from "./form-state";

/*
 * Server Actions are public endpoints: every action validates its own input on the
 * server and never trusts the form. Next.js checks the Origin header (CSRF).
 */

export async function registerAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = readFields(formData, [
    "displayName",
    "email",
    "programId",
    "yearOfStudy",
    "acceptGuidelines",
  ]);
  const { auth } = await services();
  const result = await auth.register(values);
  if (!result.ok) return toErrorState(result.error, values);
  redirect("/check-email");
}

export async function requestSignInAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["email", "next"]);
  const { auth } = await services();
  const result = await auth.requestSignIn({ email: values.email, next: values.next || undefined });
  if (!result.ok) return toErrorState(result.error, { email: values.email });
  redirect("/check-email");
}

export async function confirmSignInAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const { token } = readFields(formData, ["token"]);
  const { auth } = await services();
  const result = await auth.completeSignIn(token);
  if (!result.ok) {
    return {
      status: "error",
      message:
        result.error === "invalid_link"
          ? "This link is invalid, has expired or was already used. Request a new one to continue."
          : "We couldn't sign you in with this link. Please register again.",
      fieldErrors: {},
      values: {},
    };
  }
  await setSessionCookie(result.value.session);
  revalidatePath("/", "layout");
  redirect(result.value.redirectTo);
}

export async function signOutAction(): Promise<void> {
  const token = await readSessionToken();
  const { auth } = await services();
  await auth.signOut(token);
  await clearSessionCookie();
  revalidatePath("/", "layout");
  redirect("/login?signedOut=1");
}

/** Development only: one-click sign-in as a fictional demo account. */
export async function devSignInAction(formData: FormData): Promise<void> {
  const { dev } = await services();
  if (!dev) throw new Error("Development sign-in is not available in this environment.");
  const session = await dev.signInAsDemo(String(formData.get("accountId") ?? ""));
  if (!session) throw new Error("Unknown demo account.");
  await setSessionCookie(session);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

function readFields<const K extends string>(
  formData: FormData,
  keys: readonly K[],
): Record<K, string> {
  const values = {} as Record<K, string>;
  for (const key of keys) {
    const value = formData.get(key);
    values[key] = typeof value === "string" ? value : "";
  }
  return values;
}

function toErrorState(error: AuthFormError, values: Record<string, string>): FormState {
  if (error.kind === "rate_limited") {
    const minutes = Math.ceil(error.retryAfterSeconds / 60);
    return {
      status: "error",
      message: `Too many link requests for this address. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      fieldErrors: {},
      values,
    };
  }
  return {
    status: "error",
    message: "Please check the highlighted fields.",
    fieldErrors: error.fieldErrors,
    values,
  };
}
