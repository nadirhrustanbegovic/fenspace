// The students' visible posts across all courses, for Home, Top Contributors, profiles and
// search (D-40). Each table is read on its own and combined in code (D-44). Only visible posts
// in courses of the catalog count: answers only under visible questions, replies only under
// visible answers.

import { findOffering, type Catalog } from "./catalog.ts";
import type { Db } from "./database.ts";

/** Where a post is shown. The frontend turns it into a page address. */
export type ContentTarget =
  | { type: "course"; courseId: number }
  | { type: "note"; courseId: number; offeringId: number; weekNumber: number; noteId: number }
  | { type: "question"; questionId: number; answerId: number | null };

export type NoteItem = {
  id: number;
  studentId: number;
  courseId: number;
  offeringId: number;
  weekNumber: number;
  title: string;
  description: string | null;
  createdAt: string;
};

export type QuestionItem = {
  id: number;
  studentId: number;
  courseId: number;
  kind: "faq" | "discussion";
  title: string;
  details: string | null;
  createdAt: string;
  acceptedAnswerId: number | null;
  acceptedAt: string | null;
  /** A discussion question a moderator moved into the FAQ; it still shows its asker. */
  promoted: boolean;
};

export type AnswerItem = {
  id: number;
  studentId: number;
  questionId: number;
  body: string;
  createdAt: string;
};

export type ReplyItem = { id: number; studentId: number; answerId: number; createdAt: string };

export type VisibleContent = {
  notes: NoteItem[];
  questions: QuestionItem[];
  questionById: Record<number, QuestionItem>;
  answers: AnswerItem[];
  answerById: Record<number, AnswerItem>;
  replies: ReplyItem[];
};

type NoteRow = {
  note_id: number;
  student_id: number;
  offering_id: number;
  week_number: number;
  title: string;
  description: string | null;
  upload_date: string | null;
  updated_at: string | null;
};

type QuestionRow = {
  question_id: number;
  student_id: number;
  course_id: number | null;
  kind: string;
  question: string | null;
  details: string | null;
  created_at: string | null;
  accepted_answer_id: number | null;
  accepted_at: string | null;
  promoted_at: string | null;
};

type AnswerRow = {
  answer_id: number;
  student_id: number;
  question_id: number;
  answer_text: string | null;
  created_at: string | null;
};

type ReplyRow = { reply_id: number; student_id: number; answer_id: number; created_at: string };

export function loadVisibleContent(db: Db, catalog: Catalog): VisibleContent {
  const noteRows = db
    .prepare(
      `SELECT note_id, student_id, offering_id, week_number, title, description, upload_date,
        updated_at FROM notes WHERE visibility = 'visible'`,
    )
    .all() as NoteRow[];
  const notes: NoteItem[] = [];
  noteRows.forEach((row) => {
    const offering = findOffering(catalog, row.offering_id);
    // Notes in weeks an admin dropped from the semester aren't shown anywhere (D-51).
    if (
      offering !== null &&
      catalog.courseById[offering.courseId] &&
      row.week_number <= catalog.periodById[offering.periodId].weekCount
    ) {
      notes.push({
        id: row.note_id,
        studentId: row.student_id,
        courseId: offering.courseId,
        offeringId: row.offering_id,
        weekNumber: row.week_number,
        title: row.title,
        description: row.description,
        createdAt: row.upload_date ?? row.updated_at ?? "",
      });
    }
  });

  const questionRows = db
    .prepare(
      `SELECT question_id, student_id, course_id, kind, question, details, created_at,
        accepted_answer_id, accepted_at, promoted_at FROM questions WHERE visibility = 'visible'`,
    )
    .all() as QuestionRow[];
  const questions: QuestionItem[] = [];
  const questionById: Record<number, QuestionItem> = {};
  questionRows.forEach((row) => {
    if (row.course_id !== null && catalog.courseById[row.course_id]) {
      const question: QuestionItem = {
        id: row.question_id,
        studentId: row.student_id,
        courseId: row.course_id,
        kind: row.kind === "faq" ? "faq" : "discussion",
        title: row.question ?? "",
        details: row.details,
        createdAt: row.created_at ?? "",
        acceptedAnswerId: row.accepted_answer_id,
        acceptedAt: row.accepted_at,
        promoted: row.promoted_at !== null,
      };
      questions.push(question);
      questionById[question.id] = question;
    }
  });

  const answerRows = db
    .prepare(
      `SELECT answer_id, student_id, question_id, answer_text, created_at FROM answers
        WHERE visibility = 'visible'`,
    )
    .all() as AnswerRow[];
  const answers: AnswerItem[] = [];
  const answerById: Record<number, AnswerItem> = {};
  answerRows.forEach((row) => {
    if (questionById[row.question_id]) {
      const answer: AnswerItem = {
        id: row.answer_id,
        studentId: row.student_id,
        questionId: row.question_id,
        body: row.answer_text ?? "",
        createdAt: row.created_at ?? "",
      };
      answers.push(answer);
      answerById[answer.id] = answer;
    }
  });

  const replyRows = db
    .prepare(
      `SELECT reply_id, student_id, answer_id, created_at FROM replies
        WHERE visibility = 'visible'`,
    )
    .all() as ReplyRow[];
  const replies: ReplyItem[] = [];
  replyRows.forEach((row) => {
    if (answerById[row.answer_id]) {
      replies.push({
        id: row.reply_id,
        studentId: row.student_id,
        answerId: row.answer_id,
        createdAt: row.created_at,
      });
    }
  });

  return {
    notes: notes,
    questions: questions,
    questionById: questionById,
    answers: answers,
    answerById: answerById,
    replies: replies,
  };
}

export function courseTarget(courseId: number): ContentTarget {
  return { type: "course", courseId: courseId };
}

export function noteTarget(note: NoteItem): ContentTarget {
  return {
    type: "note",
    courseId: note.courseId,
    offeringId: note.offeringId,
    weekNumber: note.weekNumber,
    noteId: note.id,
  };
}

export function questionTarget(questionId: number, answerId: number | null = null): ContentTarget {
  return { type: "question", questionId: questionId, answerId: answerId };
}

/** Newest first; ties keep the higher (newer) ID first. */
export function newestFirst(
  a: { createdAt: string; id: number },
  b: { createdAt: string; id: number },
): number {
  return b.createdAt.localeCompare(a.createdAt) || b.id - a.id;
}
