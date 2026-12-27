import type { OverviewSection } from "../types.ts";
import Lines from "./Lines.tsx";
import styles from "./OverviewSections.module.css";

const TITLES: Record<OverviewSection["kind"], string> = {
  assessment: "Assessment",
  attendance: "Attendance",
  resources: "Resources",
  advice: "Study advice",
};

/** Where the information comes from, so official facts and student experience never mix (D-25). */
function Source({ section }: { section: OverviewSection }) {
  return (
    <p className={styles.source}>
      {section.source === "official" ? (
        <span className="badge">Official</span>
      ) : (
        <span className="badge badge-outline">Student-reported</span>
      )}
      {section.sourceNote !== "" ? (
        <span className={styles.note}> {section.sourceNote}</span>
      ) : null}
    </p>
  );
}

function Body({ section }: { section: OverviewSection }) {
  if (section.kind === "assessment") {
    let total = 0;
    section.items.forEach((item) => {
      total += item.weightPercent;
    });
    return (
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Component</th>
            <th scope="col" className={styles.weight}>
              Weight
            </th>
          </tr>
        </thead>
        <tbody>
          {section.items.map((item, index) => (
            <tr key={index}>
              <td>{item.component}</td>
              <td className={styles.weight}>{item.weightPercent}%</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td className={styles.weight}>{total}%</td>
          </tr>
        </tfoot>
      </table>
    );
  }
  if (section.kind === "resources") {
    return (
      <ul className={styles.items}>
        {section.items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    );
  }
  return (
    <p className={styles.text}>
      <Lines text={section.text} />
    </p>
  );
}

export default function OverviewSections({ sections }: { sections: OverviewSection[] }) {
  return (
    <>
      {sections.map((section, index) => (
        <section key={index} className={styles.section} aria-labelledby={`overview-${index}`}>
          <h3 id={`overview-${index}`} className={styles.title}>
            {TITLES[section.kind]}
          </h3>
          <Source section={section} />
          <Body section={section} />
        </section>
      ))}
    </>
  );
}
