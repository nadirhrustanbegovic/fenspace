import { useEffect, useState } from "react";
import { getJson } from "../api.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import type { MailboxMessage } from "../types.ts";
import styles from "./DevMailbox.module.css";

type MailboxState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "success"; messages: MailboxMessage[] };

/** Shows sent times in Sarajevo time, like the old dev mailbox. */
function formatSentAt(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Europe/Sarajevo",
  });
}

/** Development only: emails FENSpace would have sent. */
export default function DevMailbox() {
  usePageTitle("Dev mailbox");
  const [state, setState] = useState<MailboxState>({ status: "loading" });
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let ignore = false;
    async function load() {
      const result = await getJson<{ messages: MailboxMessage[] }>("/api/dev/mailbox");
      if (ignore) {
        return;
      }
      if (result.ok) {
        setState({ status: "success", messages: result.data.messages });
      } else {
        setState({
          status: "error",
          error:
            result.status === 404
              ? "The dev mailbox is only available in development."
              : result.error,
        });
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [reloads]);

  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <h1>Dev mailbox</h1>
        <button
          type="button"
          className="button button-outline"
          onClick={() => setReloads((previous) => previous + 1)}
        >
          Refresh
        </button>
      </div>
      <p className="muted">
        Emails aren't sent in development. Everything FENSpace would have emailed appears here,
        newest first.
      </p>

      {state.status === "loading" ? <p className="loading">Loading…</p> : null}
      {state.status === "error" ? (
        <div className="alert alert-error" role="alert">
          {state.error}
        </div>
      ) : null}
      {state.status === "success" && state.messages.length === 0 ? (
        <div className={`card ${styles.empty}`}>
          <p className="alert-title">No emails yet</p>
          <p className="muted">Register or request a sign-in link, then refresh this page.</p>
        </div>
      ) : null}
      {state.status === "success" && state.messages.length > 0 ? (
        <ol className={styles.list}>
          {state.messages.map((message) => (
            <li key={message.id}>
              <article className="card" aria-labelledby={`message-${message.id}`}>
                <h2 id={`message-${message.id}`} className={styles.subject}>
                  {message.subject}
                </h2>
                <p className={styles.meta}>
                  To {message.to} · {formatSentAt(message.sentAt)}
                </p>
                <pre className={styles.body}>{message.text}</pre>
                {message.link ? (
                  <a href={message.link} className="button">
                    Open link
                  </a>
                ) : null}
              </article>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
