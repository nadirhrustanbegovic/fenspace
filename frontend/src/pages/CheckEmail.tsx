import { Link } from "react-router";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { usePublicConfig } from "../hooks/usePublicConfig.ts";
import styles from "./Auth.module.css";

export default function CheckEmail() {
  usePageTitle("Check your inbox");
  const config = usePublicConfig();

  return (
    <>
      <div className={`card ${styles.card}`}>
        <h1>Check your inbox</h1>
        <p className={styles.description}>
          If that address can use FENSpace, we've emailed it a link. Open it to continue.
        </p>
        <ul className={styles.steps}>
          <li>The link works once and expires in 15 minutes.</li>
          <li>Can't find it? Check your Junk or Quarantine folder.</li>
          <li>
            Wrong address? <Link to="/login">Try again</Link>.
          </li>
        </ul>
      </div>

      {config.status === "success" && config.config.devTools ? (
        <div className={`alert alert-warning ${styles.devPanel}`}>
          <p className="alert-title">Development mode: no email was sent.</p>
          <p>
            Messages are kept in the dev mailbox instead.{" "}
            <Link to="/dev/mailbox">Open dev mailbox</Link>
          </p>
        </div>
      ) : null}
    </>
  );
}
