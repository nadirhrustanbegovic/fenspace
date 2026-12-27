import { Link } from "react-router";
import { useAuth } from "../hooks/useAuth.ts";
import Icon from "./Icon.tsx";
import Logo from "./Logo.tsx";
import styles from "./PublicHeader.module.css";
import ThemeToggle from "./ThemeToggle.tsx";

/** Header of the public pages: log in and register, or back to Home when signed in. */
export default function PublicHeader() {
  const { viewer } = useAuth();

  return (
    <header className={styles.header}>
      <div className={`page-width ${styles.inner}`}>
        <Link to="/" className={styles.logo}>
          <Logo />
        </Link>
        <nav aria-label="Account" className={styles.actions}>
          <ThemeToggle />
          {viewer ? (
            <Link to="/dashboard" className="button">
              Open dashboard <Icon name="arrow-right" size={18} />
            </Link>
          ) : (
            <>
              <Link to="/login" className="button button-ghost">
                Log in
              </Link>
              <Link to="/register" className="button">
                Get started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
