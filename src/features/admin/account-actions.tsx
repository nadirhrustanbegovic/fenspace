"use client";

import { PencilLine, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { NativeSelectOption } from "@/components/ui/native-select";
import { DISPLAY_NAME_MAX_LENGTH } from "@/domain/auth-schemas";
import type { AccountStatus, Role } from "@/domain/identity";
import { actionFieldError, actionFieldValue } from "@/features/forms/form-state";
import { ActionDialog } from "./action-dialog";
import { renameAction, setRoleAction, setStatusAction } from "./actions";

/** Change role, suspend or reactivate, and correct the display name of one account. */
export function AccountActions({
  account,
}: {
  account: { id: string; displayName: string; role: Role; status: AccountStatus };
}) {
  const name = account.displayName;
  const suspended = account.status === "suspended";

  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger={
          <Button type="button" size="sm" variant="outline">
            <ShieldCheck data-icon="inline-start" aria-hidden />
            Change role
            <span className="sr-only"> of {name}</span>
          </Button>
        }
        title={`Change the role of ${name}`}
        description="Moderators review reports, hide content, lock discussions and curate FAQs. Admin rights are only given with the server command."
        submitLabel="Save role"
        action={setRoleAction.bind(null, account.id)}
      >
        {(state) => (
          <SelectField
            name="role"
            label="Role"
            defaultValue={actionFieldValue(state, "role") ?? account.role}
            error={actionFieldError(state, "role")}
          >
            <NativeSelectOption value="student">Student</NativeSelectOption>
            <NativeSelectOption value="moderator">Moderator</NativeSelectOption>
          </SelectField>
        )}
      </ActionDialog>

      <ActionDialog
        trigger={
          <Button type="button" size="sm" variant="outline">
            <PencilLine data-icon="inline-start" aria-hidden />
            Rename
            <span className="sr-only"> {name}</span>
          </Button>
        }
        title={`Correct the display name of ${name}`}
        description="Students can't change their own name, so nobody can pose as someone else. Their posts show the new name."
        submitLabel="Save name"
        action={renameAction.bind(null, account.id)}
      >
        {(state) => (
          <TextField
            name="displayName"
            label="Display name"
            defaultValue={actionFieldValue(state, "displayName") ?? name}
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            error={actionFieldError(state, "displayName")}
            required
          />
        )}
      </ActionDialog>

      {suspended ? (
        <ActionDialog
          trigger={
            <Button type="button" size="sm" variant="outline">
              <UserCheck data-icon="inline-start" aria-hidden />
              Reactivate
              <span className="sr-only"> {name}</span>
            </Button>
          }
          title={`Reactivate ${name}?`}
          description="They can sign in again, and their profile and posts show their name again."
          submitLabel="Reactivate"
          action={setStatusAction.bind(null, account.id, "active")}
        />
      ) : (
        <ActionDialog
          trigger={
            <Button type="button" size="sm" variant="ghost" className="text-destructive">
              <UserX data-icon="inline-start" aria-hidden />
              Suspend
              <span className="sr-only"> {name}</span>
            </Button>
          }
          title={`Suspend ${name}?`}
          description="They're signed out at once and can't sign in. Their content stays, without a link to their profile. You can reactivate them later."
          submitLabel="Suspend"
          destructive
          action={setStatusAction.bind(null, account.id, "suspended")}
        />
      )}
    </div>
  );
}
