import { Link } from "react-router";
import { qaPath, type QaTab } from "../paths.ts";
import styles from "./QaTabs.module.css";

const TABS: { id: QaTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "faq", label: "FAQ" },
  { id: "discussion", label: "Discussion" },
];

/** The three parts of Course Q&A (brief §6). Switching keeps the course and the semester. */
export default function QaTabs({
  courseId,
  offeringId,
  current,
}: {
  courseId: number;
  offeringId: number;
  current: QaTab;
}) {
  return (
    <nav aria-label="Course Q&A" className={styles.nav}>
      <ul className={styles.list}>
        {TABS.map((tab) => (
          <li key={tab.id}>
            <Link
              to={qaPath(courseId, offeringId, tab.id)}
              aria-current={tab.id === current ? "page" : undefined}
              className={tab.id === current ? `${styles.tab} ${styles.current}` : styles.tab}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
