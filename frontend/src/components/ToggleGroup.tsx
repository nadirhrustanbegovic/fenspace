import styles from "./ToggleGroup.module.css";

type ToggleGroupProps = {
  /** Names the group for screen readers, such as "Sort submissions". */
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
};

/** A row of buttons where one is chosen, such as "Most votes | Newest". */
export default function ToggleGroup({ label, options, value, onChange }: ToggleGroupProps) {
  return (
    <div role="group" aria-label={label} className={styles.group}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          className={option.value === value ? `${styles.button} ${styles.current}` : styles.button}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
