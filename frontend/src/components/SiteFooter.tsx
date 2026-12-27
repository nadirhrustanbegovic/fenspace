import { Link } from "react-router";
import styles from "./SiteFooter.module.css";

export default function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`page-width ${styles.inner}`}>
        <p className={styles.disclaimer}>
          FENSpace is an independent student project. It is not an official service of the
          International University of Sarajevo, and student contributions are not official course
          information.
        </p>
        <nav aria-label="Footer">
          <ul className={styles.links}>
            <li>
              <Link to="/guidelines">Community guidelines</Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
