import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { postJson } from "../api.ts";
import FormField, { describedBy } from "../components/FormField.tsx";
import { useAuth } from "../hooks/useAuth.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { usePublicConfig } from "../hooks/usePublicConfig.ts";
import { forgetNextPath, readNextPath } from "../nextPath.ts";
import type { FieldErrors } from "../types.ts";
import styles from "./Auth.module.css";

export default function Login() {
  usePageTitle("Log in");
  const navigate = useNavigate();
  const { viewer, notice, setNotice } = useAuth();
  const config = usePublicConfig();
  const domain = config.status === "success" ? config.config.allowedEmailDomains[0] : "";

  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (email.trim() === "") {
      setErrors({ email: "Enter your IUS student email." });
      setFormError(null);
      document.getElementById("email")?.focus();
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setNotice(null);
    const result = await postJson<{ status: string }>("/api/auth/login", {
      email: email,
      next: readNextPath(),
    });
    setSubmitting(false);
    if (result.ok) {
      // The page to return to is now part of the emailed link.
      forgetNextPath();
      navigate("/check-email");
      return;
    }
    setErrors(result.fields);
    // A single field error is already shown under the field.
    setFormError(result.fields.email ? null : result.error);
    if (result.fields.email) {
      document.getElementById("email")?.focus();
    }
  }

  return (
    <>
      {viewer ? (
        <div className="alert">
          <p className="alert-title">You're already signed in as {viewer.displayName}.</p>
          <Link to="/dashboard">Go to your dashboard</Link>
        </div>
      ) : null}

      <div className={`card ${styles.card}`}>
        <h1>Log in to FENSpace</h1>
        <p className={styles.description}>
          Enter your IUS student email and we'll send you a secure sign-in link. No password needed.
        </p>

        <form onSubmit={handleSubmit} noValidate>
          {notice ? (
            <div className="alert" role="status">
              {notice}
            </div>
          ) : null}
          {formError ? (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          ) : null}

          <FormField
            id="email"
            label="IUS student email"
            hint={domain ? `Your address ending in @${domain}.` : undefined}
            error={errors.email}
          >
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="email"
              spellCheck={false}
              placeholder={domain ? `name.surname@${domain}` : undefined}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={describedBy("email", domain !== "", errors.email)}
              required
            />
          </FormField>

          <button type="submit" className="button button-large button-block" disabled={submitting}>
            {submitting ? "Sending link…" : "Email me a sign-in link"}
          </button>
        </form>

        <p className={styles.footer}>
          New to FENSpace? <Link to="/register">Create an account</Link>
        </p>
      </div>

      {config.status === "success" && config.config.devTools ? (
        <div className={`alert alert-warning ${styles.devPanel}`}>
          <p className="alert-title">Development sign-in</p>
          <p>
            Emails aren't really sent in development. Request a link, then open it from the{" "}
            <Link to="/dev/mailbox">dev mailbox</Link>.
          </p>
        </div>
      ) : null}
    </>
  );
}
