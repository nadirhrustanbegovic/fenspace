import { usePageTitle } from "../hooks/usePageTitle.ts";
import styles from "./TextPage.module.css";

const SECTIONS = [
  {
    id: "respect",
    title: "Be respectful",
    points: [
      "Discuss courses and ideas, not people. No personal attacks, harassment or discrimination.",
      "Difficulty ratings and comments are about the course experience, not about an instructor as a person.",
      "Write the kind of answer you would want to find.",
    ],
  },
  {
    id: "integrity",
    title: "Protect academic integrity",
    points: [
      "Never share answers to assessments that are still open, or exams you are not authorized to share.",
      "Notes and explanations should help others learn, not let them skip the work.",
      "When in doubt, follow your instructor's course policy.",
    ],
  },
  {
    id: "sharing",
    title: "Only share what you're allowed to share",
    points: [
      "Upload your own notes, or material whose author has allowed sharing.",
      "Don't upload instructor slides, textbooks or other copyrighted material without permission.",
      "Student contributions are not official course information. Always check the current syllabus.",
    ],
  },
  {
    id: "privacy",
    title: "Keep personal information private",
    points: [
      "Don't post anyone's contact details, grades, photos or other private information.",
      "Remove personal information from files before uploading them.",
    ],
  },
  {
    id: "moderation",
    title: "Reporting and moderation",
    points: [
      "Report content that is inaccurate, inappropriate, copyrighted or sensitive. Reports are reviewed by student moderators.",
      "Moderators can hide content and lock discussions that break these guidelines.",
      "Repeated or serious violations can lead to account suspension.",
    ],
  },
];

export default function Guidelines() {
  usePageTitle("Community guidelines");

  return (
    <div className={styles.page}>
      <span className="badge badge-outline">Draft · pending team approval</span>
      <h1>Community guidelines</h1>
      <p className={styles.lead}>
        FENSpace works because students share useful, honest and allowed material. By joining, you
        agree to these guidelines.
      </p>
      {SECTIONS.map((section) => (
        <section
          key={section.id}
          aria-labelledby={`guideline-${section.id}`}
          className={styles.section}
        >
          <h2 id={`guideline-${section.id}`}>{section.title}</h2>
          <ul>
            {section.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
