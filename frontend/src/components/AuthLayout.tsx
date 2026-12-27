import type { ReactNode } from "react";
import { Link } from "react-router";
import styles from "./AuthLayout.module.css";
import Logo from "./Logo.tsx";
import ThemeToggle from "./ThemeToggle.tsx";

/** Frame of the sign-in pages: logo, theme switch, one narrow column and a short footer. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className={`page-width ${styles.header}`}>
        <Link to="/" className={styles.logo}>
          <Logo />
        </Link>
        <div className={styles.actions}>
          <ThemeToggle />
        </div>
      </header>
      <main id="main-content" className={styles.main}>
        {children}
      </main>
      <footer className={styles.footer}>
        Independent student project, not an official IUS service ·{" "}
        <Link to="/guidelines">Community guidelines</Link>
      </footer>
    </>
  );
}
