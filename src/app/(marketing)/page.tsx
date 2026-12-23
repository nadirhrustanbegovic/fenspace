import {
  ArrowBigUp,
  ArrowRight,
  Check,
  History,
  MessagesSquare,
  NotebookText,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { services } from "@/server/container";

export const metadata: Metadata = {
  title: { absolute: "FENSpace · Study notes and course Q&A for IUS students" },
};

/** The allowed student domain comes from configuration, not from copy. */
async function EligibleDomain() {
  const { config } = await services();
  return <>{config.allowedEmailDomains.map((domain) => `@${domain}`).join(" or ")}</>;
}

function EligibleDomainText() {
  return (
    <Suspense fallback="IUS student">
      <EligibleDomain />
    </Suspense>
  );
}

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

/** Decorative illustration of the weekly notes view (fictional content). */
function HeroPreview() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-md select-none">
      <div className="absolute -inset-4 -z-10 rounded-3xl bg-linear-to-br from-accent via-background to-secondary" />
      <div className="rounded-2xl border bg-card p-5 shadow-lg shadow-brand-ink/5">
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="font-semibold text-brand-ink">CSX 101 · Intro to Programming</span>
          <span>Fall 2026/27</span>
        </div>
        <div className="mt-4 grid gap-3">
          {PREVIEW_WEEKS.map((item) => (
            <div key={item.week} className="rounded-xl border bg-background/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Week {item.week} · {item.topic}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-brand-ink">
                  <ArrowBigUp className="size-3.5" />
                  {item.votes}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-foreground">{item.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                PDF · {item.pages} pages · {item.submissions} submissions
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  description,
  points,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  points: string[];
}) {
  return (
    <article className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-sm">
      <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-brand-ink">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold text-brand-ink">{title}</h3>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {points.map((point) => (
          <li key={point} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

const PRINCIPLES: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: ArrowBigUp,
    title: "Votes surface quality",
    description:
      "One vote per student per item keeps rankings fair, so the most helpful material rises to the top.",
  },
  {
    icon: History,
    title: "Knowledge that lasts",
    description:
      "Good notes and advice stay available for the next class, clearly labeled with the semester they're from.",
  },
  {
    icon: ShieldCheck,
    title: "Safe and respectful",
    description:
      "Community guidelines, reporting and moderation keep content accurate, fair and allowed to be shared.",
  },
];

export default function LandingPage() {
  return (
    <>
      <section className="border-b bg-card">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="flex flex-col items-start gap-6">
            <Badge variant="secondary" className="h-6 px-2.5">
              Built by students, for IUS students
            </Badge>
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-brand-ink sm:text-5xl">
              Course notes and answers, organized week by week.
            </h1>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              FENSpace collects the most useful study notes and course advice from students who have
              already taken your classes, ranked by the community so the best material rises to the
              top.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 px-5 text-base">
                <Link href="/register">
                  Get started
                  <ArrowRight data-icon="inline-end" aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
                <Link href="/login">Log in</Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Free for IUS students with a <EligibleDomainText /> email address.
            </p>
          </div>
          <HeroPreview />
        </div>
      </section>

      <section
        aria-labelledby="features-title"
        className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20"
      >
        <div className="max-w-2xl">
          <h2
            id="features-title"
            className="text-2xl font-semibold tracking-tight text-brand-ink sm:text-3xl"
          >
            Two tools for every course
          </h2>
          <p className="mt-2 text-muted-foreground">
            Everything is organized around the course you&apos;re taking, the semester it ran and
            the week you&apos;re in.
          </p>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <FeatureCard
            icon={NotebookText}
            title="Weekly study notes"
            description="Open a course and see one card per teaching week, featuring the top-voted notes. Preview PDFs in your browser, browse every submission or upload your own."
            points={[
              "The most useful note for each week, chosen by student votes",
              "Every submission one click away, by votes or newest first",
              "Past semesters kept and clearly labeled",
            ]}
          />
          <FeatureCard
            icon={MessagesSquare}
            title="Course Q&A"
            description="Know what to expect before the semester starts, and get unstuck while it's under way."
            points={[
              "Course overview with difficulty ratings per instructor and semester",
              "Curated FAQ with the best student answers on top",
              "Open discussion for any question about the course",
            ]}
          />
        </div>
      </section>

      <section aria-labelledby="principles-title" className="border-y bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2
            id="principles-title"
            className="text-2xl font-semibold tracking-tight text-brand-ink sm:text-3xl"
          >
            Run by the community
          </h2>
          <ul className="mt-10 grid gap-8 md:grid-cols-3">
            {PRINCIPLES.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex flex-col gap-3">
                <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-brand-ink">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="font-semibold text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground">{description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="join-title" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-start gap-6 rounded-2xl bg-brand-ink p-8 text-white md:flex-row md:items-center md:justify-between md:p-10 dark:border dark:border-primary-strong/30 dark:bg-accent dark:text-foreground">
          <div className="flex max-w-2xl flex-col gap-2">
            <h2 id="join-title" className="text-2xl font-semibold tracking-tight">
              Who can join?
            </h2>
            <p className="text-white/85 dark:text-muted-foreground">
              Any IUS student with a <EligibleDomainText /> email address. Content focuses on FENS
              courses, and students from every faculty are welcome.
            </p>
          </div>
          <Button asChild size="lg" className="h-11 shrink-0 px-5 text-base">
            <Link href="/register">Create your account</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
