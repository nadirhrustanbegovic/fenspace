import { Link } from "react-router";
import { searchPath } from "../paths.ts";
import Icon from "./Icon.tsx";
import type { Viewer } from "../types.ts";
import styles from "./AppHeader.module.css";
import Logo from "./Logo.tsx";
import ThemeToggle from "./ThemeToggle.tsx";
import UserMenu from "./UserMenu.tsx";

export type Section = "home" | "courses" | "contributors" | null;

/** Main navigation. More tabs can be added to this list later (D-38). */
const NAV_ITEMS: { section: Section; label: string; to: string }[] = [
  { section: "home", label: "Home", to: "/dashboard" },
  { section: "courses", label: "Courses", to: "/courses" },
  { section: "contributors", label: "Top Contributors", to: "/contributors" },
];

/** Header of every signed-in page. The logo always goes back to Home. */
export default function AppHeader({ viewer, section }: { viewer: Viewer; section: Section }) {
  return (
    <header className={styles.header}>
      <div className={`page-width ${styles.inner}`}>
        <Link to="/dashboard" className={styles.logo}>
          <Logo alt="FENSpace, go to Home" />
        </Link>
        <div className={styles.actions}>
          <Link
            to={searchPath()}
            className="button button-ghost button-icon"
            aria-label="Search"
            title="Search"
          >
            <Icon name="search" />
          </Link>
          <ThemeToggle />
          <UserMenu viewer={viewer} />
        </div>
        <nav aria-label="Main" className={styles.nav}>
          <ul>
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <Link to={item.to} aria-current={item.section === section ? "page" : undefined}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
