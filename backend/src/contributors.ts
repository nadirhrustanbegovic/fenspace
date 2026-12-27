// Top Contributors (D-39): who has helped other students most. Points reward helpful work over
// volume: a shared note or an answer counts for more than a question or a reply, and upvotes
// and accepted answers show that others found it useful. Only visible posts count, and
// suspended accounts are not listed.

import { findAccountById, findProgramName, type Account } from "./accounts.ts";
import type { Catalog, Period } from "./catalog.ts";
import { loadVisibleContent } from "./content.ts";
import type { Db } from "./database.ts";

export const CONTRIBUTION_POINTS = {
  note: 5,
  answer: 3,
  question: 1,
  reply: 1,
  upvote: 1,
  acceptedAnswer: 5,
};

/** Rows on the leaderboard; the viewer's own place is shown even below it. */
export const LEADERBOARD_SIZE = 50;

export type LeaderboardPeriod = "semester" | "all";

export function toLeaderboardPeriod(value: unknown): LeaderboardPeriod {
  return value === "all" ? "all" : "semester";
}

type Counts = {
  notes: number;
  questions: number;
  answers: number;
  replies: number;
  upvotesReceived: number;
  acceptedAnswers: number;
};

/** The name of one of the counts above. */
type Counter =
  "notes" | "questions" | "answers" | "replies" | "upvotesReceived" | "acceptedAnswers";

type Totals = Counts & {
  studentId: number;
  points: number;
  /** The latest counted contribution: on a tie, whoever reached the score first ranks higher. */
  lastAt: string;
};

/** One leaderboard row. Public details only: never the email or the account number. */
export type ContributorEntry = Counts & {
  rank: number;
  name: string;
  profileId: string;
  programName: string | null;
  points: number;
  isViewer: boolean;
};

export type Leaderboard = {
  period: LeaderboardPeriod;
  /** "Fall 2026/27"; null for all time, or when no semester has started yet. */
  periodLabel: string | null;
  /** At most LEADERBOARD_SIZE rows; the first three form the podium. */
  entries: ContributorEntry[];
  /** The viewer's own row, also below the list; null without points. */
  viewerEntry: ContributorEntry | null;
  /** Everyone with at least one point in the period. */
  contributorCount: number;
  pointValues: typeof CONTRIBUTION_POINTS;
};

/** Where one student stands, for their profile. Null where they have no points. */
export type Standing = {
  semester: { rank: number; points: number; periodLabel: string | null } | null;
  allTime: { rank: number; points: number } | null;
  /** All-time counts, also for students without a rank. */
  totals: Counts;
};

/**
 * "This semester": the one running today, otherwise the most recent one that has started
 * (between semesters), otherwise none.
 */
export function leaderboardSemester(catalog: Catalog, today: string): Period | null {
  const started: Period[] = [];
  for (const key in catalog.periodById) {
    const period = catalog.periodById[key];
    if (period.startsOn <= today) {
      started.push(period);
    }
  }
  started.sort((a, b) => b.startsOn.localeCompare(a.startsOn));
  return started.find((period) => today <= period.endsOn) ?? started[0] ?? null;
}

// Upvotes count when they were cast. Each vote table names its post in its own column.
const VOTE_TABLES: { kind: string; sql: string; idColumn: string }[] = [
  { kind: "note", sql: "SELECT note_id, created_at FROM note_likes", idColumn: "note_id" },
  {
    kind: "question",
    sql: "SELECT question_id, created_at FROM question_likes",
    idColumn: "question_id",
  },
  { kind: "answer", sql: "SELECT answer_id, created_at FROM answer_likes", idColumn: "answer_id" },
  { kind: "reply", sql: "SELECT reply_id, created_at FROM reply_likes", idColumn: "reply_id" },
];

/** Each student's points, highest first. `semester` limits them to that semester's dates. */
function rankedTotals(db: Db, catalog: Catalog, semester: Period | null): Totals[] {
  const totals: Record<number, Totals> = {};
  function inRange(at: string | null): boolean {
    if (semester === null) {
      return true;
    }
    if (at === null || at === "") {
      return false;
    }
    const day = at.slice(0, 10);
    return day >= semester.startsOn && day <= semester.endsOn;
  }
  function add(studentId: number, counter: Counter, at: string | null): void {
    if (!inRange(at)) {
      return;
    }
    if (!(studentId in totals)) {
      totals[studentId] = {
        studentId: studentId,
        notes: 0,
        questions: 0,
        answers: 0,
        replies: 0,
        upvotesReceived: 0,
        acceptedAnswers: 0,
        points: 0,
        lastAt: "",
      };
    }
    const entry = totals[studentId];
    entry[counter] = entry[counter] + 1;
    if (at !== null && at > entry.lastAt) {
      entry.lastAt = at;
    }
  }

  const content = loadVisibleContent(db, catalog);
  const authorOf: Record<string, Record<number, number>> = {
    note: {},
    question: {},
    answer: {},
    reply: {},
  };
  content.notes.forEach((note) => {
    authorOf.note[note.id] = note.studentId;
    add(note.studentId, "notes", note.createdAt);
  });
  content.questions.forEach((question) => {
    authorOf.question[question.id] = question.studentId;
    add(question.studentId, "questions", question.createdAt);
  });
  content.answers.forEach((answer) => {
    authorOf.answer[answer.id] = answer.studentId;
    add(answer.studentId, "answers", answer.createdAt);
    const question = content.questionById[answer.questionId];
    if (question.kind === "discussion" && question.acceptedAnswerId === answer.id) {
      add(answer.studentId, "acceptedAnswers", question.acceptedAt ?? answer.createdAt);
    }
  });
  content.replies.forEach((reply) => {
    authorOf.reply[reply.id] = reply.studentId;
    add(reply.studentId, "replies", reply.createdAt);
  });

  // Upvotes for visible posts only.
  VOTE_TABLES.forEach((table) => {
    const authors = authorOf[table.kind];
    const votes = db.prepare(table.sql).all() as Record<string, unknown>[];
    votes.forEach((vote) => {
      const targetId = vote[table.idColumn] as number;
      if (targetId in authors) {
        add(authors[targetId], "upvotesReceived", vote.created_at as string | null);
      }
    });
  });

  const list: Totals[] = [];
  for (const key in totals) {
    const entry = totals[key];
    entry.points =
      entry.notes * CONTRIBUTION_POINTS.note +
      entry.answers * CONTRIBUTION_POINTS.answer +
      entry.questions * CONTRIBUTION_POINTS.question +
      entry.replies * CONTRIBUTION_POINTS.reply +
      entry.upvotesReceived * CONTRIBUTION_POINTS.upvote +
      entry.acceptedAnswers * CONTRIBUTION_POINTS.acceptedAnswer;
    list.push(entry);
  }
  return list;
}

type Ranked = { totals: Totals; account: Account }[];

/** The student's place in the list (0 is first), or -1. */
function placeOf(ranked: Ranked, studentId: number): number {
  for (let i = 0; i < ranked.length; i++) {
    if (ranked[i].account.id === studentId) {
      return i;
    }
  }
  return -1;
}

/**
 * Students with at least one point and an active account: most points first; on a tie,
 * whoever reached the score first, then by name, then by account number.
 */
function rank(db: Db, totals: Totals[]): Ranked {
  const ranked: Ranked = [];
  totals.forEach((entry) => {
    const account = findAccountById(db, entry.studentId);
    if (entry.points > 0 && account !== null && account.status === "active") {
      ranked.push({ totals: entry, account: account });
    }
  });
  ranked.sort(
    (a, b) =>
      b.totals.points - a.totals.points ||
      a.totals.lastAt.localeCompare(b.totals.lastAt) ||
      a.account.displayName.localeCompare(b.account.displayName) ||
      a.account.id - b.account.id,
  );
  return ranked;
}

export function leaderboard(
  db: Db,
  catalog: Catalog,
  viewer: Account,
  period: LeaderboardPeriod,
  today: string,
): Leaderboard {
  const semester = period === "semester" ? leaderboardSemester(catalog, today) : null;
  const ranked =
    period === "semester" && semester === null ? [] : rank(db, rankedTotals(db, catalog, semester));

  const programNames: Record<number, string | null> = {};
  function toEntry(index: number): ContributorEntry {
    const item = ranked[index];
    const programId = item.account.programId;
    if (!(programId in programNames)) {
      programNames[programId] = findProgramName(db, programId);
    }
    return {
      rank: index + 1,
      name: item.account.displayName,
      profileId: item.account.publicId,
      programName: programNames[programId],
      points: item.totals.points,
      notes: item.totals.notes,
      questions: item.totals.questions,
      answers: item.totals.answers,
      replies: item.totals.replies,
      upvotesReceived: item.totals.upvotesReceived,
      acceptedAnswers: item.totals.acceptedAnswers,
      isViewer: item.account.id === viewer.id,
    };
  }

  const entries: ContributorEntry[] = [];
  for (let i = 0; i < ranked.length && i < LEADERBOARD_SIZE; i++) {
    entries.push(toEntry(i));
  }
  const ownIndex = placeOf(ranked, viewer.id);
  return {
    period: period,
    periodLabel: semester === null ? null : semester.label,
    entries: entries,
    viewerEntry: ownIndex === -1 ? null : toEntry(ownIndex),
    contributorCount: ranked.length,
    pointValues: CONTRIBUTION_POINTS,
  };
}

export function standingOf(db: Db, catalog: Catalog, studentId: number, today: string): Standing {
  const semester = leaderboardSemester(catalog, today);
  const allTotals = rankedTotals(db, catalog, null);
  const overall = rank(db, allTotals);
  const inSemester = semester === null ? [] : rank(db, rankedTotals(db, catalog, semester));
  const semesterIndex = placeOf(inSemester, studentId);
  const overallIndex = placeOf(overall, studentId);
  const own = allTotals.find((entry) => entry.studentId === studentId);
  return {
    semester:
      semesterIndex === -1
        ? null
        : {
            rank: semesterIndex + 1,
            points: inSemester[semesterIndex].totals.points,
            periodLabel: semester === null ? null : semester.label,
          },
    allTime:
      overallIndex === -1
        ? null
        : { rank: overallIndex + 1, points: overall[overallIndex].totals.points },
    totals: {
      notes: own ? own.notes : 0,
      questions: own ? own.questions : 0,
      answers: own ? own.answers : 0,
      replies: own ? own.replies : 0,
      upvotesReceived: own ? own.upvotesReceived : 0,
      acceptedAnswers: own ? own.acceptedAnswers : 0,
    },
  };
}
