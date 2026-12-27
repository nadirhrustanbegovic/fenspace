import { Link } from "react-router";
import Icon from "../components/Icon.tsx";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { usePublicConfig } from "../hooks/usePublicConfig.ts";
import styles from "./Landing.module.css";

// Fictional content for the decorative preview of the weekly notes view.
const PREVIEW_WEEKS = [
  {
    week: 3,
    topic: "Control flow",
    title: "Loops and conditionals cheat sheet",
    votes: 48,
    pages: 4,
    submissions: 6,
  },
  {
    week: 4,
    topic: "Functions",
    title: "Worked examples with solutions",
    votes: 31,
    pages: 9,
    submissions: 4,
  },
  {
    week: 5,
    topic: "Lists and loops",
    title: "Lecture summary and practice set",
    votes: 22,
    pages: 7,
    submissions: 3,
  },
];

const FEATURES = [
  {
    icon: "notebook-text",
    title: "Weekly study notes",
    description:
      "Open a course and see one card per teaching week, featuring the top-voted notes. Preview PDFs in your browser, browse every submission or upload your own.",
    points: [
      "The most useful note for each week, chosen by student votes",
      "Every submission one click away, by votes or newest first",
      "Past semesters kept and clearly labeled",
    ],
  },
  {
    icon: "messages-square",
    title: "Course Q&A",
    description:
      "Know what to expect before the semester starts, and get unstuck while it's under way.",
    points: [
      "Course overview with difficulty ratings per instructor and semester",
      "Curated FAQ with the best student answers on top",
      "Open discussion for any question about the course",
    ],
  },
];

const PRINCIPLES = [
  {
    icon: "arrow-big-up",
    title: "Votes surface quality",
    description:
      "One vote per student per item keeps rankings fair, so the most helpful material rises to the top.",
  },
  {
    icon: "history",
    title: "Knowledge that lasts",
    description:
      "Good notes and advice stay available for the next class, clearly labeled with the semester they're from.",
  },
  {
    icon: "shield-check",
    title: "Safe and respectful",
    description:
      "Community guidelines, reporting and moderation keep content accurate, fair and allowed to be shared.",
  },
];

/** "@student.ius.edu.ba", from the API, so the domain isn't written into the page text. */
function useEligibleDomain(): string {
  const result = usePublicConfig();
  if (result.status !== "success") {
    return "student";
  }
  return result.config.allowedEmailDomains.map((domain) => `@${domain}`).join(" or ");
}

function HeroPreview() {
  return (
    <div aria-hidden="true" className={styles.previewFrame}>
      <div className={styles.previewCard}>
        <p className={styles.previewHeading}>
          <strong>CSX 101 · Intro to Programming</strong>
          <span className={styles.previewSemester}>Fall 2026/27</span>
        </p>
        {PREVIEW_WEEKS.map((item) => (
          <div key={item.week} className={styles.previewWeek}>
            <p className={styles.previewWeekLabel}>
              Week {item.week} · {item.topic}
            </p>
            <span className={styles.votes}>
              <Icon name="arrow-big-up" size={14} />
              {item.votes}
            </span>
            <p className={styles.previewTitle}>{item.title}</p>
            <p className={styles.previewMeta}>
              PDF · {item.pages} pages · {item.submissions} submissions
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Landing() {
  usePageTitle("FENSpace · Study notes and course Q&A for IUS students", true);
  const domain = useEligibleDomain();

  return (
    <>
      <section className={styles.hero}>
        <div className="page-width">
          <div className="row">
            <div className={`col ${styles.heroText}`}>
              <span className="badge">Built by students, for IUS students</span>
              <h1>Course notes and answers, organized week by week.</h1>
              <p className={styles.lead}>
                FENSpace collects the most useful study notes and course advice from students who
                have already taken your classes, ranked by the community so the best material rises
                to the top.
              </p>
              <div className={styles.heroActions}>
                <Link to="/register" className="button button-large">
                  Get started <Icon name="arrow-right" size={18} />
                </Link>
                <Link to="/login" className="button button-large button-outline">
                  Log in
                </Link>
              </div>
              <p className={styles.eligibility}>
                Free for IUS students with a {domain} email address.
              </p>
            </div>
            <div className={`col ${styles.heroPreview}`}>
              <HeroPreview />
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="features-title" className={styles.section}>
        <div className="page-width">
          <h2 id="features-title">Two tools for every course</h2>
          <p className={styles.sectionIntro}>
            Everything is organized around the course you're taking, the semester it ran and the
            week you're in.
          </p>
          <div className={`row ${styles.cards}`}>
            {FEATURES.map((feature) => (
              <div key={feature.title} className={`col ${styles.featureColumn}`}>
                <article className={styles.featureCard}>
                  <span className={styles.iconTile}>
                    <Icon name={feature.icon} />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                  <ul className={styles.points}>
                    {feature.points.map((point) => (
                      <li key={point}>
                        <Icon name="check" size={16} />
                        {point}
                      </li>
                    ))}
                  </ul>
                </article>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="principles-title"
        className={`${styles.section} ${styles.sectionBand}`}
      >
        <div className="page-width">
          <h2 id="principles-title">Run by the community</h2>
          <ul className={`row ${styles.principles}`}>
            {PRINCIPLES.map((principle) => (
              <li key={principle.title} className={`col ${styles.principleColumn}`}>
                <span className={styles.iconTile}>
                  <Icon name={principle.icon} />
                </span>
                <h3>{principle.title}</h3>
                <p>{principle.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="join-title" className={styles.section}>
        <div className="page-width">
          <div className={styles.join}>
            <h2 id="join-title">Who can join?</h2>
            <p>
              Any IUS student with a {domain} email address. Content focuses on FENS courses, and
              students from every faculty are welcome.
            </p>
            <Link to="/register" className="button button-large">
              Create your account
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
