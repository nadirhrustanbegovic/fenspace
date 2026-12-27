import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { postJson } from "../api.ts";
import { useAuth } from "../hooks/useAuth.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import styles from "./Auth.module.css";

/**
 * Opened from the emailed link (/verify/<token>, R3 11). Opening the page doesn't use the
 * link up: the student presses Continue, so email security scanners that open links in
 * advance can't sign in or waste the one-time link.
 */
export default function Verify() {
  usePageTitle("Confirm sign-in");
  const { token } = useParams();
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [linkState, setLinkState] = useState<"checking" | "valid" | "invalid">("checking");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let ignore = false;
    async function check() {
      const result = await postJson<{ valid: boolean }>("/api/auth/check-link", { token: token });
      if (!ignore) {
        setLinkState(result.ok && result.data.valid ? "valid" : "invalid");
      }
    }
    check();
    return () => {
      ignore = true;
    };
  }, [token]);

  async function handleContinue() {
    setSubmitting(true);
    setError(null);
    const result = await postJson<{ redirectTo: string }>("/api/auth/verify", { token: token });
    if (result.ok) {
      await refresh();
      navigate(result.data.redirectTo);
      return;
    }
    setSubmitting(false);
    setError(result.error);
  }

  return (
    <div className={`card ${styles.card}`}>
      <h1>Confirm sign-in</h1>
      <p className={styles.description}>
        Continue to finish signing in. This extra step stops email security scanners from using up
        your one-time link.
      </p>

      {linkState === "checking" ? <p className="muted">Checking your link…</p> : null}

      {linkState === "invalid" ? (
        <div className="alert alert-error" role="alert">
          <p className="alert-title">This link is invalid, has expired or was already used.</p>
          <Link to="/login">Request a new sign-in link</Link>
        </div>
      ) : null}

      {error ? (
        <div className="alert alert-error" role="alert">
          <p className="alert-title">{error}</p>
          <Link to="/login">Request a new link</Link>
        </div>
      ) : null}

      {linkState === "valid" && error === null ? (
        <button
          type="button"
          className="button button-large button-block"
          onClick={handleContinue}
          disabled={submitting}
        >
          {submitting ? "Signing you in…" : "Continue to FENSpace"}
        </button>
      ) : null}
    </div>
  );
}
