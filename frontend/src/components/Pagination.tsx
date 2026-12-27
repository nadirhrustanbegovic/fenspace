import Icon from "./Icon.tsx";
import styles from "./Pagination.module.css";

/** Previous / Page 2 of 5 / Next. Shown only when there is more than one page. */
export default function Pagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  if (pageCount <= 1) {
    return null;
  }
  return (
    <nav aria-label="Pages" className={styles.nav}>
      <button
        type="button"
        className="button button-outline button-small"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <Icon name="chevron-left" size={16} /> Previous
      </button>
      <span className={styles.position} aria-live="polite">
        Page {page} of {pageCount}
      </span>
      <button
        type="button"
        className="button button-outline button-small"
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
      >
        Next <Icon name="chevron-right" size={16} />
      </button>
    </nav>
  );
}
