import { Link } from "react-router";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import styles from "./TextPage.module.css";

export default function NotFound() {
  usePageTitle("Page not found");

  return (
    <div className={styles.page}>
      <h1>Page not found</h1>
      <p className={styles.lead}>The page you're looking for doesn't exist or has moved.</p>
      <div className={styles.actions}>
        <Link to="/" className="button">
          Go to the home page
        </Link>
      </div>
    </div>
  );
}
