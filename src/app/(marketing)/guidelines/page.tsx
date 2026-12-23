import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Community guidelines" };

const SECTIONS: { title: string; points: string[] }[] = [
  {
    title: "Be respectful",
    points: [
      "Discuss courses and ideas, not people. No personal attacks, harassment or discrimination.",
      "Difficulty ratings and comments are about the course experience, not about an instructor as a person.",
      "Write the kind of answer you would want to find.",
    ],
  },
  {
    title: "Protect academic integrity",
    points: [
      "Never share answers to assessments that are still open, or exams you are not authorized to share.",
      "Notes and explanations should help others learn, not let them skip the work.",
      "When in doubt, follow your instructor's course policy.",
    ],
  },
  {
    title: "Only share what you're allowed to share",
    points: [
      "Upload your own notes, or material whose author has allowed sharing.",
      "Don't upload instructor slides, textbooks or other copyrighted material without permission.",
      "Student contributions are not official course information. Always check the current syllabus.",
    ],
  },
  {
    title: "Keep personal information private",
    points: [
      "Don't post anyone's contact details, grades, photos or other private information.",
      "Remove personal information from files before uploading them.",
    ],
  },
  {
    title: "Reporting and moderation",
    points: [
      "Report content that is inaccurate, inappropriate, copyrighted or sensitive. Reports are reviewed by student moderators.",
      "Moderators can hide content and lock discussions that break these guidelines.",
      "Repeated or serious violations can lead to account suspension.",
    ],
  },
];

export default function GuidelinesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
      <Badge variant="outline">Draft · pending team approval</Badge>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-brand-ink">
        Community guidelines
      </h1>
      <p className="mt-3 text-lg text-muted-foreground">
        FENSpace works because students share useful, honest and allowed material. By joining, you
        agree to these guidelines.
      </p>
      <div className="mt-10 flex flex-col gap-8">
        {SECTIONS.map((section) => {
          const headingId = `guideline-${section.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
          return (
            <section key={section.title} aria-labelledby={headingId}>
              <h2 id={headingId} className="text-xl font-semibold tracking-tight text-foreground">
                {section.title}
              </h2>
              <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-muted-foreground marker:text-primary-strong">
                {section.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
