import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { postJson } from "../api.ts";
import FormField, { describedBy, focusFirstError } from "../components/FormField.tsx";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { usePrograms } from "../hooks/usePrograms.ts";
import { usePublicConfig } from "../hooks/usePublicConfig.ts";
import { YEAR_OF_STUDY_OPTIONS } from "../labels.ts";
import type { FieldErrors } from "../types.ts";
import styles from "./Auth.module.css";

/** The form's fields, in order, so the first one with a problem can get the focus. */
const FIELD_ORDER = ["displayName", "email", "programId", "yearOfStudy", "acceptGuidelines"];

export default function Register() {
  usePageTitle("Create your account");
  const navigate = useNavigate();
  const programs = usePrograms();
  const config = usePublicConfig();
  const domain = config.status === "success" ? config.config.allowedEmailDomains[0] : "";

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [programId, setProgramId] = useState("");
  const [yearOfStudy, setYearOfStudy] = useState("");
  const [acceptGuidelines, setAcceptGuidelines] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Quick checks before sending; the server checks everything again (W5 48).
  function checkForm(): FieldErrors {
    const found: FieldErrors = {};
    if (displayName.trim() === "") {
      found.displayName = "Enter a display name.";
    }
    if (email.trim() === "") {
      found.email = "Enter your IUS student email.";
    }
    if (programId === "") {
      found.programId = "Choose your study program.";
    }
    if (!acceptGuidelines) {
      found.acceptGuidelines = "Please accept the community guidelines to continue.";
    }
    return found;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const found = checkForm();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setFormError("Please fix the highlighted fields.");
      focusFirstError(found, FIELD_ORDER);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    const result = await postJson<{ status: string }>("/api/auth/register", {
      displayName: displayName,
      email: email,
      programId: programId,
      yearOfStudy: yearOfStudy,
      acceptGuidelines: acceptGuidelines,
    });
    setSubmitting(false);
    if (result.ok) {
      navigate("/check-email");
      return;
    }
    // Keep what was typed, and show the server's messages next to the fields.
    setErrors(result.fields);
    setFormError(result.error);
    focusFirstError(result.fields, FIELD_ORDER);
  }

  return (
    <div className={`card ${styles.card}`}>
      <h1>Create your FENSpace account</h1>
      <p className={styles.description}>
        Open to all IUS students. We'll email you a link to confirm your student address; no
        password needed.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        ) : null}

        <FormField
          id="displayName"
          label="Display name"
          hint="Shown next to your notes, questions and answers."
          error={errors.displayName}
        >
          <input
            id="displayName"
            className="input"
            type="text"
            autoComplete="nickname"
            maxLength={40}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            aria-invalid={errors.displayName ? true : undefined}
            aria-describedby={describedBy("displayName", true, errors.displayName)}
            required
          />
        </FormField>

        <FormField
          id="email"
          label="IUS student email"
          hint={
            domain
              ? `Must end with @${domain}. Other students never see your email address.`
              : "Other students never see your email address."
          }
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
            aria-describedby={describedBy("email", true, errors.email)}
            required
          />
        </FormField>

        <FormField
          id="programId"
          label="Study program"
          error={errors.programId ?? (programs.status === "error" ? programs.error : undefined)}
        >
          <select
            id="programId"
            className="input"
            value={programId}
            onChange={(e) => setProgramId(e.target.value)}
            aria-invalid={errors.programId ? true : undefined}
            aria-describedby={describedBy("programId", false, errors.programId)}
            required
          >
            <option value="" disabled>
              {programs.status === "loading" ? "Loading programs…" : "Choose your program"}
            </option>
            {programs.status === "success"
              ? programs.groups.map((group) => (
                  <optgroup key={group.facultyId} label={group.facultyName}>
                    {group.programs.map((program) => (
                      <option key={program.id} value={String(program.id)}>
                        {program.name}
                      </option>
                    ))}
                  </optgroup>
                ))
              : null}
          </select>
        </FormField>

        <FormField id="yearOfStudy" label="Year of study (optional)" error={errors.yearOfStudy}>
          <select
            id="yearOfStudy"
            className="input"
            value={yearOfStudy}
            onChange={(e) => setYearOfStudy(e.target.value)}
            aria-invalid={errors.yearOfStudy ? true : undefined}
            aria-describedby={describedBy("yearOfStudy", false, errors.yearOfStudy)}
          >
            <option value="">Prefer not to say</option>
            {YEAR_OF_STUDY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>

        <div className="form-field">
          <div className="checkbox-field">
            <input
              id="acceptGuidelines"
              type="checkbox"
              checked={acceptGuidelines}
              onChange={(e) => setAcceptGuidelines(e.target.checked)}
              aria-invalid={errors.acceptGuidelines ? true : undefined}
              aria-describedby={describedBy("acceptGuidelines", false, errors.acceptGuidelines)}
            />
            <label htmlFor="acceptGuidelines">
              I agree to follow the{" "}
              <Link to="/guidelines" target="_blank" rel="noopener">
                community guidelines
              </Link>
              , including only sharing material I'm allowed to share.
            </label>
          </div>
          {errors.acceptGuidelines ? (
            <p id="acceptGuidelines-error" className="form-error">
              {errors.acceptGuidelines}
            </p>
          ) : null}
        </div>

        <button type="submit" className="button button-large button-block" disabled={submitting}>
          {submitting ? "Sending confirmation link…" : "Create account"}
        </button>
      </form>

      <p className={styles.footer}>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </div>
  );
}
