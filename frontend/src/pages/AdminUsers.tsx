import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { sendJson } from "../api.ts";
import AdminBack from "../components/AdminBack.tsx";
import FormField, { describedBy, focusFirstError } from "../components/FormField.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import ModerationAction from "../components/ModerationAction.tsx";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { MODERATION_REASON_MAX_LENGTH } from "../labels.ts";
import { adminUsersPath, profilePath } from "../paths.ts";
import type { AccountAdminView, AccountSearch, FieldErrors } from "../types.ts";
import styles from "./Admin.module.css";

const MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 40;

/**
 * Users and roles (/admin/users and /admin/users/:query): find accounts by name or email,
 * then change the role, suspend or reactivate, or correct the display name. Each change needs
 * a reason. Admins are only made with the server command (npm run admin:grant).
 */
export default function AdminUsers() {
  const params = useParams();
  const navigate = useNavigate();
  const query = (params.query ?? "").trim();
  const [typed, setTyped] = useState(query);
  const [problem, setProblem] = useState<string | null>(null);
  usePageTitle(query === "" ? "Users and roles" : `Users: ${query}`);

  // A new query from the back button replaces what was typed.
  useEffect(() => {
    setTyped(query);
  }, [query]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const words = typed.trim();
    if (words.length < MIN_LENGTH) {
      setProblem(`Type at least ${MIN_LENGTH} characters.`);
      document.getElementById("account-query")?.focus();
      return;
    }
    setProblem(null);
    navigate(adminUsersPath(words));
  }

  return (
    <>
      <AdminBack />
      <h1 className="page-title">Users and roles</h1>
      <p className="page-description">
        Make students moderators, suspend accounts or correct a display name. Every change needs a
        reason and is kept in the audit log.
      </p>

      <form role="search" onSubmit={submit} noValidate className={`card ${styles.searchForm}`}>
        <label htmlFor="account-query" className="form-label">
          Find an account
        </label>
        <div className={styles.searchRow}>
          <input
            id="account-query"
            type="search"
            className="input"
            value={typed}
            maxLength={100}
            placeholder="Name or email"
            autoFocus={query === ""}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? "account-query-error" : "account-query-hint"}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button type="submit" className={`button ${styles.searchButton}`}>
            <Icon name="search-on-primary" size={18} /> Search
          </button>
        </div>
        {problem ? (
          <p id="account-query-error" className="form-error">
            {problem}
          </p>
        ) : (
          <p id="account-query-hint" className="form-hint">
            Every word has to appear in the name or email. Accents don't matter.
          </p>
        )}
      </form>

      {query.length >= MIN_LENGTH ? <Accounts query={query} /> : null}
    </>
  );
}

function Accounts({ query }: { query: string }) {
  const { state, reload } = useApiData<AccountSearch>(
    `/api/admin/accounts?q=${encodeURIComponent(query)}`,
    true,
  );
  const [notice, setNotice] = useState<string | null>(null);

  if (state.status === "loading") {
    return <p className="loading">Searching…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }
  const result = state.data;

  function changed(message: string) {
    setNotice(message);
    reload();
  }

  return (
    <>
      <p role="status" className={styles.count}>
        {pluralize(result.accounts.length, "account")} for “{result.query}”
        {result.more ? ". Only the first ones are shown; add more words to narrow it down." : ""}
      </p>
      {notice !== null ? (
        <div className="alert alert-success" role="status">
          <Icon name="check" size={18} /> {notice}
        </div>
      ) : null}
      {result.accounts.length === 0 ? (
        <div className="empty-state">
          <h2>No accounts found</h2>
          <p>Check the spelling, or search for part of the email address.</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {result.accounts.map((account) => (
            <li key={account.profileId}>
              <AccountCard account={account} onChanged={changed} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function AccountCard({
  account,
  onChanged,
}: {
  account: AccountAdminView;
  onChanged: (notice: string) => void;
}) {
  const [form, setForm] = useState<"none" | "role" | "name">("none");
  const headingId = `account-${account.profileId}`;
  const suspended = account.status === "suspended";

  return (
    <article aria-labelledby={headingId} className="card">
      <p className={styles.kicker}>
        <span className="badge badge-outline">{account.roleLabel}</span>
        {suspended ? (
          <>
            {" "}
            <span className="badge">Suspended</span>
          </>
        ) : null}
        {account.isSelf ? (
          <>
            {" "}
            <span className="badge badge-outline">You</span>
          </>
        ) : null}
      </p>
      <h2 id={headingId} className={styles.itemTitle}>
        <Link to={profilePath(account.profileId)}>{account.displayName}</Link>
      </h2>
      <p className={styles.email}>{account.email}</p>
      {account.programName !== null ? <p className={styles.meta}>{account.programName}</p> : null}

      {!account.canManage ? (
        <p className={`muted ${styles.actions}`}>
          {account.isSelf
            ? "You can't change your own account here."
            : "Admins are managed with the server command only."}
        </p>
      ) : null}

      {account.canManage && form === "none" ? (
        <div className={`button-row ${styles.actions}`}>
          <button
            type="button"
            className="button button-outline button-small"
            onClick={() => setForm("role")}
          >
            <Icon name="shield-check" size={16} /> Change role
            <span className="visually-hidden"> of {account.displayName}</span>
          </button>
          <button
            type="button"
            className="button button-ghost button-small"
            onClick={() => setForm("name")}
          >
            <Icon name="pencil" size={16} /> Correct name
            <span className="visually-hidden"> of {account.displayName}</span>
          </button>
          <ModerationAction
            id={`${headingId}-status`}
            label={suspended ? "Reactivate" : "Suspend"}
            subject={` ${account.displayName}`}
            icon={suspended ? "rotate-ccw" : "lock"}
            reasonLabel={
              suspended
                ? `Why are you reactivating ${account.displayName}?`
                : `Why are you suspending ${account.displayName}?`
            }
            hint={
              suspended
                ? "They can sign in again and their profile is shown again."
                : "They are signed out at once and can't sign in until reactivated. Their posts stay."
            }
            submitLabel={suspended ? "Reactivate account" : "Suspend account"}
            busyLabel="Saving…"
            danger={!suspended}
            onSubmit={(reason) =>
              sendJson("PUT", `/api/admin/accounts/${account.profileId}/status`, {
                status: suspended ? "active" : "suspended",
                reason: reason,
              })
            }
            onDone={() =>
              onChanged(
                suspended
                  ? `${account.displayName} can sign in again.`
                  : `${account.displayName} was suspended and signed out.`,
              )
            }
          />
        </div>
      ) : null}

      {form === "role" ? (
        <RoleForm
          account={account}
          onCancel={() => setForm("none")}
          onSaved={(message) => {
            setForm("none");
            onChanged(message);
          }}
        />
      ) : null}
      {form === "name" ? (
        <NameForm
          account={account}
          onCancel={() => setForm("none")}
          onSaved={(message) => {
            setForm("none");
            onChanged(message);
          }}
        />
      ) : null}
    </article>
  );
}

/** The reason box both account forms end with. */
function ReasonField({
  id,
  value,
  error,
  onChange,
}: {
  id: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <FormField id={id} label="Reason" hint="Kept in the audit log." error={error}>
      <textarea
        id={id}
        className="input"
        rows={2}
        value={value}
        maxLength={MODERATION_REASON_MAX_LENGTH}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, true, error)}
        onChange={(event) => onChange(event.target.value)}
      />
    </FormField>
  );
}

function RoleForm({
  account,
  onCancel,
  onSaved,
}: {
  account: AccountAdminView;
  onCancel: () => void;
  onSaved: (notice: string) => void;
}) {
  const base = `account-${account.profileId}-role`;
  const [role, setRole] = useState(account.role === "moderator" ? "moderator" : "student");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const order = [`${base}-student`, `${base}-reason`];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fieldErrors: FieldErrors = {};
    if (reason.trim() === "") {
      fieldErrors[order[1]] = "Give a short reason.";
      setErrors(fieldErrors);
      focusFirstError(fieldErrors, order);
      return;
    }
    setSaving(true);
    const result = await sendJson<{ status: string; account: AccountAdminView }>(
      "PUT",
      `/api/admin/accounts/${account.profileId}/role`,
      { role: role, reason: reason },
    );
    setSaving(false);
    if (result.ok) {
      onSaved(
        result.data.status === "unchanged"
          ? `${account.displayName} already had that role.`
          : `${account.displayName} is now a ${result.data.account.roleLabel.toLowerCase()}.`,
      );
      return;
    }
    if (result.fields.role) {
      fieldErrors[order[0]] = result.fields.role;
    }
    if (result.fields.reason) {
      fieldErrors[order[1]] = result.fields.reason;
    }
    setErrors(fieldErrors);
    setError(result.error);
    focusFirstError(fieldErrors, order);
  }

  return (
    <form onSubmit={submit} noValidate className={`${styles.form} ${styles.actions}`}>
      {error !== null ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}
      <fieldset className={styles.choices}>
        <legend className="form-label">Role of {account.displayName}</legend>
        <div className={`checkbox-field ${styles.choice}`}>
          <input
            id={`${base}-student`}
            type="radio"
            name={base}
            value="student"
            checked={role === "student"}
            autoFocus
            onChange={() => setRole("student")}
          />
          <label htmlFor={`${base}-student`}>Student: can post, vote and report</label>
        </div>
        <div className={`checkbox-field ${styles.choice}`}>
          <input
            id={`${base}-moderator`}
            type="radio"
            name={base}
            value="moderator"
            checked={role === "moderator"}
            onChange={() => setRole("moderator")}
          />
          <label htmlFor={`${base}-moderator`}>
            Moderator: also reviews reports, hides posts, locks discussions and curates FAQs
          </label>
        </div>
        {errors[order[0]] ? <p className="form-error">{errors[order[0]]}</p> : null}
      </fieldset>
      <ReasonField id={order[1]} value={reason} error={errors[order[1]]} onChange={setReason} />
      <div className="button-row">
        <button type="submit" className="button button-small" disabled={saving}>
          {saving ? "Saving…" : "Save role"}
        </button>
        <button type="button" className="button button-outline button-small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function NameForm({
  account,
  onCancel,
  onSaved,
}: {
  account: AccountAdminView;
  onCancel: () => void;
  onSaved: (notice: string) => void;
}) {
  const base = `account-${account.profileId}-name`;
  const [name, setName] = useState(account.displayName);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const order = [`${base}-input`, `${base}-reason`];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fieldErrors: FieldErrors = {};
    if (name.trim() === "") {
      fieldErrors[order[0]] = "Enter the display name.";
    }
    if (reason.trim() === "") {
      fieldErrors[order[1]] = "Give a short reason.";
    }
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      focusFirstError(fieldErrors, order);
      return;
    }
    setSaving(true);
    const result = await sendJson<{ status: string; account: AccountAdminView }>(
      "PUT",
      `/api/admin/accounts/${account.profileId}/name`,
      { displayName: name, reason: reason },
    );
    setSaving(false);
    if (result.ok) {
      onSaved(
        result.data.status === "unchanged"
          ? "The name was already like that."
          : `The name is now “${result.data.account.displayName}”.`,
      );
      return;
    }
    if (result.fields.displayName) {
      fieldErrors[order[0]] = result.fields.displayName;
    }
    if (result.fields.reason) {
      fieldErrors[order[1]] = result.fields.reason;
    }
    setErrors(fieldErrors);
    setError(result.error);
    focusFirstError(fieldErrors, order);
  }

  return (
    <form onSubmit={submit} noValidate className={`${styles.form} ${styles.actions}`}>
      {error !== null ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}
      <FormField
        id={order[0]}
        label="Display name"
        hint="For names that break the guidelines or are misspelled. First and last name."
        error={errors[order[0]]}
      >
        <input
          id={order[0]}
          className="input"
          value={name}
          maxLength={NAME_MAX_LENGTH}
          autoFocus
          aria-invalid={errors[order[0]] ? true : undefined}
          aria-describedby={describedBy(order[0], true, errors[order[0]])}
          onChange={(event) => setName(event.target.value)}
        />
      </FormField>
      <ReasonField id={order[1]} value={reason} error={errors[order[1]]} onChange={setReason} />
      <div className="button-row">
        <button type="submit" className="button button-small" disabled={saving}>
          {saving ? "Saving…" : "Save name"}
        </button>
        <button type="button" className="button button-outline button-small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
