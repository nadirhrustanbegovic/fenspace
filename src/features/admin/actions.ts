"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { OVERVIEW_FORM_SECTIONS } from "@/domain/catalog-admin";
import type { ActionFormState } from "@/features/forms/form-state";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import type { AdminFailure } from "@/server/services/admin-service";

/*
 * Admin Server Actions. IDs arrive bound from the page but are untrusted: every action
 * re-reads the session, and the services re-check permissions and the rules (no changes to
 * yourself or to other admins).
 */

function read(formData: FormData, keys: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    keys.map((key) => {
      const value = formData.get(key);
      return [key, typeof value === "string" ? value : ""];
    }),
  );
}

function failure(error: AdminFailure, values: Record<string, string>): ActionFormState {
  const message = (text: string): ActionFormState => ({
    status: "error",
    message: text,
    fieldErrors: {},
    values,
  });
  switch (error.kind) {
    case "validation":
      return {
        status: "error",
        message: "Please check the highlighted fields.",
        fieldErrors: error.fieldErrors,
        values,
      };
    case "forbidden":
      return message("You can't make this change.");
    case "not_found":
      return message("This item no longer exists.");
  }
}

function done(message = "Saved."): ActionFormState {
  refresh();
  return { status: "success", message };
}

// ------------------------------------------------------------------ accounts

export async function setRoleAction(
  accountId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["role", "note"]);
  const { admin } = await services();
  const result = await admin.setRole(viewer, String(accountId), values.role, values);
  return result.ok ? done("Role updated.") : failure(result.error, values);
}

export async function setStatusAction(
  accountId: string,
  status: "active" | "suspended",
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["note"]);
  const { admin } = await services();
  const result = await admin.setStatus(viewer, String(accountId), status, values);
  return result.ok
    ? done(status === "suspended" ? "Account suspended." : "Account reactivated.")
    : failure(result.error, values);
}

export async function renameAction(
  accountId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["displayName", "note"]);
  const { admin } = await services();
  const result = await admin.rename(viewer, String(accountId), values);
  return result.ok ? done("Display name updated.") : failure(result.error, values);
}

// ------------------------------------------------------------------ catalog

export async function updatePeriodAction(
  periodId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["startsOn", "endsOn", "weekCount"]);
  const { catalogAdmin } = await services();
  const result = await catalogAdmin.updatePeriod(viewer, String(periodId), values);
  return result.ok ? done("Semester saved.") : failure(result.error, values);
}

export async function createOfferingAction(
  courseId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["periodId", "instructorId"]);
  const { catalogAdmin } = await services();
  const result = await catalogAdmin.createOffering(viewer, String(courseId), values);
  return result.ok ? done("Offering added.") : failure(result.error, values);
}

export async function setOfferingInstructorAction(
  offeringId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["instructorId"]);
  const { catalogAdmin } = await services();
  const result = await catalogAdmin.setOfferingInstructor(viewer, String(offeringId), values);
  return result.ok ? done("Professor saved.") : failure(result.error, values);
}

const OVERVIEW_KEYS = OVERVIEW_FORM_SECTIONS.flatMap(({ kind }) => [
  `${kind}Content`,
  `${kind}Source`,
  `${kind}Note`,
]);

export async function saveOverviewAction(
  offeringId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, OVERVIEW_KEYS);
  const { catalogAdmin } = await services();
  const result = await catalogAdmin.saveOverview(viewer, String(offeringId), values);
  if (!result.ok) return failure(result.error, values);
  redirect(`/admin/catalog/courses/${encodeURIComponent(result.value.courseId)}?saved=overview`);
}
