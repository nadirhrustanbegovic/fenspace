import type { CourseOverview } from "@/domain/catalog";
import type { Answer, Question, Reply } from "@/domain/qa";
import type { DifficultyRating } from "@/domain/ratings";

/*
 * FICTIONAL Q&A seed data: course overviews, FAQ entries, discussions and difficulty
 * ratings for the sample courses. Authors are the fictional sample/demo accounts.
 */

type SeedVoteTarget = "question" | "answer" | "reply";

export interface QaSeed {
  overviews: CourseOverview[];
  questions: Question[];
  answers: Answer[];
  replies: Reply[];
  votes: { targetType: SeedVoteTarget; targetId: string; voterId: string; createdAt: Date }[];
  ratings: DifficultyRating[];
}

const at = (iso: string) => new Date(iso);

const OVERVIEWS: CourseOverview[] = [
  {
    offeringId: "off_csx101_2026_27_fall",
    updatedAt: at("2026-10-01T08:00:00Z"),
    sections: [
      {
        kind: "assessment",
        source: "official",
        sourceNote: "Course syllabus, Fall 2026/27",
        items: [
          { component: "Weekly labs", weightPercent: 20 },
          { component: "Midterm exam", weightPercent: 30 },
          { component: "Final project", weightPercent: 20 },
          { component: "Final exam", weightPercent: 30 },
        ],
      },
      {
        kind: "attendance",
        source: "official",
        sourceNote: "Course syllabus, Fall 2026/27",
        text: "Lab attendance is required: at least 70% of lab sessions.",
      },
      {
        kind: "resources",
        source: "student",
        sourceNote: "Suggested by students who took the course in Fall 2025/26",
        items: [
          "The lab handouts: most exam questions are variations of lab exercises.",
          "A free online Python tutorial with exercises (any reputable one works).",
          "Past students' weekly notes on FENSpace.",
        ],
      },
      {
        kind: "advice",
        source: "student",
        sourceNote: "Compiled by student moderators from FAQ answers",
        text: "Start the final project early and practise writing code by hand before the exams.",
      },
    ],
  },
  {
    offeringId: "off_csx101_2025_26_fall",
    updatedAt: at("2025-10-01T08:00:00Z"),
    sections: [
      {
        kind: "assessment",
        source: "official",
        sourceNote: "Course syllabus, Fall 2025/26",
        items: [
          { component: "Weekly labs", weightPercent: 25 },
          { component: "Midterm exam", weightPercent: 35 },
          { component: "Final exam", weightPercent: 40 },
        ],
      },
    ],
  },
  {
    offeringId: "off_mtx101_2026_27_fall",
    updatedAt: at("2026-10-01T08:00:00Z"),
    sections: [
      {
        kind: "assessment",
        source: "official",
        sourceNote: "Course syllabus, Fall 2026/27",
        items: [
          { component: "Quizzes", weightPercent: 20 },
          { component: "Midterm exam", weightPercent: 35 },
          { component: "Final exam", weightPercent: 45 },
        ],
      },
      {
        kind: "advice",
        source: "student",
        sourceNote: "Reported by students, Fall 2025/26",
        text: "Do every exercise set from the tutorials; the exams follow the same style.",
      },
    ],
  },
];

function question(
  id: string,
  courseId: string,
  kind: Question["kind"],
  authorId: string,
  title: string,
  body: string | null,
  createdAt: string,
  extra: Partial<Question> = {},
): Question {
  return {
    id,
    courseId,
    offeringId: null,
    kind,
    authorId,
    title,
    body,
    acceptedAnswerId: null,
    acceptedAt: null,
    lockedAt: null,
    lockedById: null,
    promotedAt: null,
    promotedById: null,
    visibility: "visible",
    createdAt: at(createdAt),
    updatedAt: at(createdAt),
    ...extra,
  };
}

const QUESTIONS: Question[] = [
  // CSX 101 FAQ (curated by the demo moderator)
  question(
    "q_c101_faq_midterm",
    "crs_csx101",
    "faq",
    "usr_demo_moderator",
    "How should I prepare for the midterm?",
    null,
    "2026-09-20T08:00:00Z",
  ),
  question(
    "q_c101_faq_final",
    "crs_csx101",
    "faq",
    "usr_demo_moderator",
    "Is the final exam cumulative?",
    null,
    "2026-09-20T08:05:00Z",
  ),
  question(
    "q_c101_faq_resources",
    "crs_csx101",
    "faq",
    "usr_demo_moderator",
    "What resources are useful for this course?",
    null,
    "2026-09-20T08:10:00Z",
  ),
  question(
    "q_c101_faq_attendance",
    "crs_csx101",
    "faq",
    "usr_demo_moderator",
    "Is attendance required?",
    "Lectures, labs, or both?",
    "2026-09-20T08:15:00Z",
  ),
  // A discussion question that moderators promoted into the FAQ (keeps its author).
  question(
    "q_c101_faq_setup",
    "crs_csx101",
    "faq",
    "usr_sample_06",
    "Which editor should I use for the labs?",
    "Does it matter which code editor we use?",
    "2026-10-03T12:00:00Z",
    { promotedAt: at("2026-10-10T09:00:00Z"), promotedById: "usr_demo_moderator" },
  ),
  // MTX 101 FAQ
  question(
    "q_m101_faq_midterm",
    "crs_mtx101",
    "faq",
    "usr_demo_moderator",
    "How should I prepare for the midterm?",
    null,
    "2026-09-20T09:00:00Z",
  ),
  // CSX 101 discussion
  question(
    "q_c101_python",
    "crs_csx101",
    "discussion",
    "usr_sample_02",
    "Is Python 3.12 fine for the labs?",
    "The lab handout mentions an older version. Will my 3.12 install cause problems?",
    "2026-10-02T10:00:00Z",
    {
      offeringId: "off_csx101_2026_27_fall",
      acceptedAnswerId: "a_c101_python_1",
      acceptedAt: at("2026-10-02T12:00:00Z"),
    },
  ),
  question(
    "q_c101_recursion",
    "crs_csx101",
    "discussion",
    "usr_sample_05",
    "Recursion examples beyond factorial?",
    "Factorial and Fibonacci make sense, but I struggle with anything else. Any good practice problems?",
    "2026-11-18T15:00:00Z",
    { offeringId: "off_csx101_2026_27_fall" },
  ),
  question(
    "q_c101_lab4",
    "crs_csx101",
    "discussion",
    "usr_demo_student",
    "Does anyone know if the lab 4 deadline was extended?",
    null,
    "2026-11-25T18:00:00Z",
    { offeringId: "off_csx101_2026_27_fall" },
  ),
  question(
    "q_c101_videos",
    "crs_csx101",
    "discussion",
    "usr_sample_07",
    "Good video explanations of loops?",
    "Looking for short videos, ideally under 10 minutes.",
    "2026-10-12T09:30:00Z",
    {
      offeringId: "off_csx101_2026_27_fall",
      acceptedAnswerId: "a_c101_videos_1",
      acceptedAt: at("2026-10-13T08:00:00Z"),
    },
  ),
  // MTX 101 discussion: the demo student's question, so "For you" on Home has something.
  question(
    "q_m101_lhopital",
    "crs_mtx101",
    "discussion",
    "usr_demo_student",
    "When should I use L'Hôpital's rule?",
    "I never know whether to simplify first or go straight to derivatives.",
    "2026-11-26T17:00:00Z",
    {
      offeringId: "off_mtx101_2026_27_fall",
      acceptedAnswerId: "a_m101_lhopital_1",
      acceptedAt: at("2026-11-27T20:00:00Z"),
    },
  ),
];

function answer(
  id: string,
  questionId: string,
  authorId: string,
  body: string,
  createdAt: string,
  offeringId: string | null = null,
): Answer {
  return {
    id,
    questionId,
    authorId,
    body,
    offeringId,
    visibility: "visible",
    createdAt: at(createdAt),
    updatedAt: at(createdAt),
  };
}

const ANSWERS: Answer[] = [
  answer(
    "a_m101_lhopital_1",
    "q_m101_lhopital",
    "usr_sample_08",
    "Only when you get 0/0 or ∞/∞ after substituting. Always try simplifying or factoring first; it's usually faster.",
    "2026-11-27T09:00:00Z",
  ),
  answer(
    "a_c101_midterm_1",
    "q_c101_faq_midterm",
    "usr_sample_03",
    "Redo all lab exercises without looking at your old solutions, then do the review sheet from week 7. Most questions are small variations of lab tasks.",
    "2025-11-20T10:00:00Z",
    "off_csx101_2025_26_fall",
  ),
  answer(
    "a_c101_midterm_2",
    "q_c101_faq_midterm",
    "usr_sample_01",
    "Practise writing code on paper. The midterm is handwritten and you can't run anything.",
    "2026-11-05T10:00:00Z",
    "off_csx101_2026_27_fall",
  ),
  answer(
    "a_c101_midterm_3",
    "q_c101_faq_midterm",
    "usr_sample_08",
    "Form a study group the week before and quiz each other on tracing loops.",
    "2026-11-06T10:00:00Z",
    "off_csx101_2026_27_fall",
  ),
  answer(
    "a_c101_final_1",
    "q_c101_faq_final",
    "usr_sample_04",
    "Yes, it covers the whole semester, with more weight on the second half.",
    "2026-01-20T10:00:00Z",
    "off_csx101_2025_26_fall",
  ),
  answer(
    "a_c101_resources_1",
    "q_c101_faq_resources",
    "usr_sample_02",
    "The lab handouts are the most useful resource. Read them before the lab, not during.",
    "2026-10-15T10:00:00Z",
    "off_csx101_2026_27_fall",
  ),
  answer(
    "a_c101_resources_2",
    "q_c101_faq_resources",
    "usr_sample_05",
    "Any free interactive Python course helps for extra practice.",
    "2025-12-01T10:00:00Z",
    "off_csx101_2025_26_fall",
  ),
  answer(
    "a_c101_setup_1",
    "q_c101_faq_setup",
    "usr_sample_01",
    "Any editor works. VS Code with the Python extension is what most people use in the labs.",
    "2026-10-03T14:00:00Z",
    "off_csx101_2026_27_fall",
  ),
  answer(
    "a_m101_midterm_1",
    "q_m101_faq_midterm",
    "usr_sample_07",
    "Do all tutorial exercise sets twice. Limits and derivative rules come up every year.",
    "2026-01-15T10:00:00Z",
    null,
  ),
  answer(
    "a_c101_python_1",
    "q_c101_python",
    "usr_sample_01",
    "3.12 is fine. Everything in the labs works on any Python 3.10 or newer.",
    "2026-10-02T11:00:00Z",
  ),
  answer(
    "a_c101_python_2",
    "q_c101_python",
    "usr_sample_03",
    "It works, but install it with the 'Add to PATH' option ticked, otherwise the terminal won't find it. That cost me an hour.",
    "2026-10-02T12:30:00Z",
  ),
  answer(
    "a_c101_recursion_1",
    "q_c101_recursion",
    "usr_sample_04",
    "Try summing a list recursively, reversing a string, and counting files in nested folders. They all follow the same base case / recursive case pattern.",
    "2026-11-18T17:00:00Z",
  ),
  answer(
    "a_c101_videos_1",
    "q_c101_videos",
    "usr_sample_08",
    "Search for 'python for loops in 5 minutes'. Several short tutorials cover exactly the lab material.",
    "2026-10-12T11:00:00Z",
  ),
];

const REPLIES: Reply[] = [
  {
    id: "r_c101_python_2_1",
    answerId: "a_c101_python_2",
    authorId: "usr_sample_02",
    body: "Thanks, that was exactly my problem!",
    visibility: "visible",
    createdAt: at("2026-10-02T13:00:00Z"),
    updatedAt: at("2026-10-02T13:00:00Z"),
  },
  {
    id: "r_c101_python_2_2",
    answerId: "a_c101_python_2",
    authorId: "usr_sample_06",
    body: "Same here. Reinstalling with that option fixed it.",
    visibility: "visible",
    createdAt: at("2026-10-02T15:00:00Z"),
    updatedAt: at("2026-10-02T15:00:00Z"),
  },
];

const VOTER_POOL = [
  "usr_sample_01",
  "usr_sample_02",
  "usr_sample_03",
  "usr_sample_04",
  "usr_sample_05",
  "usr_sample_06",
  "usr_sample_07",
  "usr_sample_08",
  "usr_demo_business",
  "usr_demo_moderator",
];

const VOTE_COUNTS: [SeedVoteTarget, string, number][] = [
  ["answer", "a_c101_midterm_1", 5],
  ["answer", "a_c101_midterm_2", 2],
  ["answer", "a_c101_final_1", 3],
  ["answer", "a_c101_resources_1", 4],
  ["answer", "a_c101_resources_2", 1],
  ["answer", "a_c101_setup_1", 2],
  ["answer", "a_m101_midterm_1", 2],
  ["question", "q_c101_python", 3],
  ["question", "q_c101_recursion", 5],
  ["question", "q_c101_videos", 1],
  // The accepted answer (1 vote) is not the top-voted one (4 votes): distinct concepts.
  ["answer", "a_c101_python_1", 1],
  ["answer", "a_c101_python_2", 4],
  ["answer", "a_c101_recursion_1", 2],
  ["answer", "a_c101_videos_1", 1],
  ["reply", "r_c101_python_2_1", 1],
];

function authorOf(targetType: SeedVoteTarget, targetId: string): string | undefined {
  if (targetType === "question") return QUESTIONS.find((item) => item.id === targetId)?.authorId;
  if (targetType === "answer") return ANSWERS.find((item) => item.id === targetId)?.authorId;
  return REPLIES.find((item) => item.id === targetId)?.authorId;
}

function rating(
  offeringId: string,
  instructorId: string,
  raterId: string,
  score: number,
): DifficultyRating {
  const when = at("2026-01-25T10:00:00Z");
  return { offeringId, instructorId, raterId, score, createdAt: when, updatedAt: when };
}

/** [offering, instructor, scores] — one score per rater from the voter pool, in order. */
const RATING_SPECS: [string, string, number[]][] = [
  ["off_csx101_2026_27_fall", "ins_ada", [3, 4, 3, 2, 4, 3]],
  // Only 3 ratings: below the privacy threshold, so the average stays hidden.
  ["off_csx101_2026_27_fall", "ins_alan", [4, 5, 4]],
  ["off_csx101_2025_26_fall", "ins_ada", [3, 3, 2, 4, 3, 3, 2]],
  ["off_mtx101_2026_27_fall", "ins_marie", [4, 4, 5, 3, 4]],
  ["off_mtx101_2025_26_fall", "ins_emmy", [3, 4, 4, 3, 4, 3, 4, 5]],
];

export function buildQaSeed(): QaSeed {
  const votes: QaSeed["votes"] = VOTE_COUNTS.flatMap(([targetType, targetId, count]) => {
    const author = authorOf(targetType, targetId);
    return VOTER_POOL.filter((voterId) => voterId !== author)
      .slice(0, count)
      .map((voterId, index) => ({
        targetType,
        targetId,
        voterId,
        createdAt: new Date(at("2026-11-20T08:00:00Z").getTime() + index * 60_000),
      }));
  });

  const ratings = RATING_SPECS.flatMap(([offeringId, instructorId, scores]) =>
    scores.map((score, index) => rating(offeringId, instructorId, VOTER_POOL[index] ?? "", score)),
  );

  return {
    overviews: OVERVIEWS,
    questions: QUESTIONS,
    answers: ANSWERS,
    replies: REPLIES,
    votes,
    ratings,
  };
}
