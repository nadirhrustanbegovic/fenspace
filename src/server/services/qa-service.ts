import "server-only";
import { avatarAnimalFor, type AvatarAnimal } from "@/domain/avatars";
import * as z from "zod";
import type { Viewer } from "@/domain/identity";
import { can } from "@/domain/permissions";
import {
  answerSchema,
  askQuestionSchema,
  DISCUSSION_PAGE_SIZE,
  editAnswerSchema,
  editQuestionSchema,
  faqQuestionSchema,
  replySchema,
  type Answer,
  type DiscussionSort,
  type Question,
  type QuestionKind,
  type Reply,
} from "@/domain/qa";
import { compareByNewest, compareByVotes, sortItems } from "@/domain/ranking";
import { err, ok, type Result } from "@/domain/result";
import { excerpt } from "@/domain/text";
import type { Clock } from "@/server/clock";
import type {
  AccountRepository,
  CatalogRepository,
  QaRepository,
  ReportRepository,
  VoteRepository,
  VoteTargetType,
} from "@/server/ports";
import type { ContentType } from "@/domain/moderation";
import type { RateLimiter } from "@/server/rate-limit";

/** What every piece of Q&A content offers for reporting and moderation. */
interface SafetyFields {
  /** Public profile ID of the author; null for deleted or suspended accounts. */
  authorProfileId: string | null;
  /** Students can report other people's content; moderators hide it instead. */
  canReport: boolean;
  viewerReported: boolean;
  canModerate: boolean;
}

export interface ReplyView extends SafetyFields {
  id: string;
  body: string;
  authorName: string;
  authorAnimal: AvatarAnimal | null;
  createdAt: Date;
  edited: boolean;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
}

export interface AnswerView extends SafetyFields {
  id: string;
  /** Null when the author removed the answer but replies to it remain. */
  body: string | null;
  removed: boolean;
  authorName: string | null;
  authorAnimal: AvatarAnimal | null;
  createdAt: Date;
  edited: boolean;
  /** Semester the advice is based on (FAQ answers). */
  periodLabel: string | null;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
  /** Chosen by the asker. */
  isAccepted: boolean;
  /** Most upvotes among several answers. Independent of `isAccepted`. */
  isTopVoted: boolean;
  canReply: boolean;
  replies: ReplyView[];
}

export interface QuestionView extends SafetyFields {
  id: string;
  kind: QuestionKind;
  course: { id: string; code: string; title: string };
  title: string;
  body: string | null;
  authorName: string;
  authorAnimal: AvatarAnimal | null;
  createdAt: Date;
  edited: boolean;
  periodLabel: string | null;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
  canEdit: boolean;
  canRemove: boolean;
  canAcceptAnswers: boolean;
  canPromote: boolean;
  canAnswer: boolean;
  /** A moderator locked the discussion: no new answers or replies. */
  locked: boolean;
  resolved: boolean;
  promotedFromDiscussion: boolean;
  answerCount: number;
}

export interface ThreadView {
  question: QuestionView;
  answers: AnswerView[];
  /** Semesters an answer can be tagged with. */
  semesterOptions: { id: string; label: string }[];
}

export interface FaqItemView {
  id: string;
  title: string;
  body: string | null;
  /** Set when the entry started as a student's discussion question. */
  askedByName: string | null;
  /** Ranked by votes; replies are shown on the question page. */
  answers: AnswerView[];
}

export interface DiscussionSummary {
  id: string;
  title: string;
  excerpt: string | null;
  authorName: string;
  authorAnimal: AvatarAnimal | null;
  createdAt: Date;
  periodLabel: string | null;
  voteCount: number;
  answerCount: number;
  resolved: boolean;
}

export interface DiscussionPage {
  items: DiscussionSummary[];
  page: number;
  pageCount: number;
  total: number;
}

export type QaFailure =
  | { kind: "validation"; fieldErrors: Record<string, string[] | undefined> }
  | { kind: "not_found" }
  | { kind: "forbidden" }
  | { kind: "locked" }
  | { kind: "rate_limited"; retryAfterSeconds: number };

export type QaVoteTarget = Exclude<VoteTargetType, "note">;
export type QaVoteFailure = "not_found" | "own_content" | "forbidden";

export interface QaServiceDeps {
  qa: QaRepository;
  votes: VoteRepository;
  accounts: AccountRepository;
  catalog: CatalogRepository;
  reports: ReportRepository;
  clock: Clock;
  postLimiter: RateLimiter;
}

const FORMER_STUDENT = "Former student";

interface AuthorInfo {
  name: string;
  /** Null for suspended accounts: their profile isn't shown. */
  profileId: string | null;
}
type AuthorMap = ReadonlyMap<string, AuthorInfo>;

function nameOf(authors: AuthorMap, authorId: string): string {
  return authors.get(authorId)?.name ?? FORMER_STUDENT;
}

/** The author's avatar, or null for a deleted account (shown as "Former student"). */
function animalOf(authors: AuthorMap, authorId: string): AvatarAnimal | null {
  return authors.has(authorId) ? avatarAnimalFor(authorId) : null;
}

function profileOf(authors: AuthorMap, authorId: string): string | null {
  return authors.get(authorId)?.profileId ?? null;
}

/**
 * Course Q&A: curated FAQ, open discussion, answers, replies and votes. Every rule
 * (ownership, roles, visibility, voting) is enforced here, whatever the UI shows.
 */
export class QaService {
  constructor(private readonly deps: QaServiceDeps) {}

  // ---------------------------------------------------------------- reading

  async getFaq(viewer: Viewer, courseId: string): Promise<FaqItemView[] | null> {
    if (!(await this.deps.catalog.getCourse(courseId))) return null;
    const questions = (await this.deps.qa.listQuestions(courseId, "faq")).sort(
      (a, b) =>
        (a.promotedAt ?? a.createdAt).getTime() - (b.promotedAt ?? b.createdAt).getTime() ||
        a.id.localeCompare(b.id),
    );
    const answers = (await this.deps.qa.listAnswers(questions.map((item) => item.id))).filter(
      (answer) => answer.visibility === "visible",
    );
    const [labels, names] = await Promise.all([
      this.periodLabels(courseId),
      this.authorNames([
        ...answers.map((answer) => answer.authorId),
        ...questions.filter((item) => item.promotedAt).map((item) => item.authorId),
      ]),
    ]);
    const answerViews = await this.answerViews(viewer, answers, labels, names, null, new Map());

    return questions.map((question) => {
      const ranked = sortItems(
        answerViews.filter((view, index) => answers[index]?.questionId === question.id),
        "top",
      );
      return {
        id: question.id,
        title: question.title,
        body: question.body,
        askedByName: question.promotedAt ? nameOf(names, question.authorId) : null,
        answers: markTopVoted(ranked),
      };
    });
  }

  async listDiscussion(
    _viewer: Viewer,
    courseId: string,
    sort: DiscussionSort,
    page: number,
  ): Promise<DiscussionPage | null> {
    if (!(await this.deps.catalog.getCourse(courseId))) return null;
    const questions = await this.deps.qa.listQuestions(courseId, "discussion");
    const ids = questions.map((question) => question.id);
    const [answerCounts, voteCounts, labels, names] = await Promise.all([
      this.deps.qa.countVisibleAnswers(ids),
      this.deps.votes.countVotes("question", ids),
      this.periodLabels(courseId),
      this.authorNames(questions.map((question) => question.authorId)),
    ]);

    let items: DiscussionSummary[] = questions.map((question) => ({
      id: question.id,
      title: question.title,
      excerpt: question.body ? excerpt(question.body) : null,
      authorName: nameOf(names, question.authorId),
      authorAnimal: animalOf(names, question.authorId),
      createdAt: question.createdAt,
      periodLabel: question.offeringId ? (labels.get(question.offeringId) ?? null) : null,
      voteCount: voteCounts.get(question.id) ?? 0,
      answerCount: answerCounts.get(question.id) ?? 0,
      resolved: question.acceptedAnswerId !== null,
    }));
    if (sort === "unanswered") items = items.filter((item) => item.answerCount === 0);
    items.sort(sort === "popular" ? compareByVotes : compareByNewest);

    const pageCount = Math.max(1, Math.ceil(items.length / DISCUSSION_PAGE_SIZE));
    const current = Math.min(Math.max(1, page), pageCount);
    return {
      items: items.slice((current - 1) * DISCUSSION_PAGE_SIZE, current * DISCUSSION_PAGE_SIZE),
      page: current,
      pageCount,
      total: items.length,
    };
  }

  async getThread(viewer: Viewer, questionId: string): Promise<ThreadView | null> {
    const question = await this.deps.qa.getQuestion(questionId);
    if (!question || question.visibility !== "visible") return null;
    const course = await this.deps.catalog.getCourse(question.courseId);
    if (!course) return null;

    const answers = await this.deps.qa.listAnswers([question.id]);
    const replies = (await this.deps.qa.listReplies(answers.map((answer) => answer.id))).sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
    );
    // Removed answers stay as placeholders only while replies to them remain.
    const shown = answers.filter(
      (answer) =>
        answer.visibility === "visible" || replies.some((reply) => reply.answerId === answer.id),
    );
    const [labels, names, questionVotes, questionReported] = await Promise.all([
      this.periodLabels(course.id),
      this.authorNames([
        question.authorId,
        ...shown.map((answer) => answer.authorId),
        ...replies.map((reply) => reply.authorId),
      ]),
      this.voteState(viewer, "question", [question.id]),
      this.reportedBy(viewer, "question", [question.id]),
    ]);

    const replyViews = await this.replyViews(viewer, replies, names);
    const repliesByAnswer = new Map<string, ReplyView[]>();
    replies.forEach((reply, index) => {
      const view = replyViews[index];
      if (view)
        repliesByAnswer.set(reply.answerId, [...(repliesByAnswer.get(reply.answerId) ?? []), view]);
    });

    const isDiscussion = question.kind === "discussion";
    const acceptedId = isDiscussion ? question.acceptedAnswerId : null;
    const locked = question.lockedAt !== null;
    const views = await this.answerViews(
      viewer,
      shown,
      labels,
      names,
      acceptedId,
      repliesByAnswer,
      locked,
    );
    const visible = markTopVoted(
      sortItems(
        views.filter((view) => !view.removed),
        "top",
      ),
    );
    const ordered = [
      ...visible.filter((view) => view.isAccepted),
      ...visible.filter((view) => !view.isAccepted),
      ...views.filter((view) => view.removed),
    ];

    const isOwn = question.authorId === viewer.id;
    const offerings = await this.deps.catalog.listOfferings(course.id);
    return {
      question: {
        id: question.id,
        kind: question.kind,
        course: { id: course.id, code: course.code, title: course.title },
        title: question.title,
        body: question.body,
        authorName: nameOf(names, question.authorId),
        authorAnimal: animalOf(names, question.authorId),
        authorProfileId:
          isDiscussion || question.promotedAt ? profileOf(names, question.authorId) : null,
        ...this.safety(viewer, isOwn || !isDiscussion, questionReported, question.id),
        createdAt: question.createdAt,
        edited: question.updatedAt.getTime() > question.createdAt.getTime() && !question.promotedAt,
        periodLabel: question.offeringId ? (labels.get(question.offeringId) ?? null) : null,
        voteCount: questionVotes.counts.get(question.id) ?? 0,
        viewerHasVoted: questionVotes.voted.has(question.id),
        canVote: isDiscussion && !isOwn && can(viewer.role, "content:vote"),
        isOwn,
        canEdit: isDiscussion ? isOwn : can(viewer.role, "faq:manage"),
        canRemove: isDiscussion && isOwn,
        canAcceptAnswers: isDiscussion && isOwn,
        canPromote: isDiscussion && can(viewer.role, "faq:manage"),
        canAnswer: can(viewer.role, "content:create") && !locked,
        locked,
        resolved: acceptedId !== null && visible.some((view) => view.id === acceptedId),
        promotedFromDiscussion: question.promotedAt !== null,
        answerCount: visible.length,
      },
      answers: ordered,
      semesterOptions: offerings.flatMap((offering) => {
        const label = labels.get(offering.id);
        return label ? [{ id: offering.id, label }] : [];
      }),
    };
  }

  // ---------------------------------------------------------------- questions

  async askQuestion(
    viewer: Viewer,
    courseId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    if (!can(viewer.role, "content:create")) return err({ kind: "forbidden" });
    if (!(await this.deps.catalog.getCourse(courseId))) return err({ kind: "not_found" });
    const parsed = askQuestionSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    if (!(await this.offeringBelongs(courseId, parsed.data.offeringId))) {
      return err({
        kind: "validation",
        fieldErrors: { offeringId: ["Choose a semester from the list."] },
      });
    }
    const limited = this.consumePostLimit(viewer);
    if (limited) return err(limited);

    const question = await this.deps.qa.createQuestion({
      courseId,
      offeringId: parsed.data.offeringId,
      kind: "discussion",
      authorId: viewer.id,
      title: parsed.data.title,
      body: parsed.data.body,
      createdAt: this.deps.clock(),
    });
    return ok({ questionId: question.id });
  }

  /** Moderators curate FAQ entries for a course. */
  async createFaq(
    viewer: Viewer,
    courseId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    if (!can(viewer.role, "faq:manage")) return err({ kind: "forbidden" });
    if (!(await this.deps.catalog.getCourse(courseId))) return err({ kind: "not_found" });
    const parsed = faqQuestionSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));

    const question = await this.deps.qa.createQuestion({
      courseId,
      offeringId: null,
      kind: "faq",
      authorId: viewer.id,
      title: parsed.data.title,
      body: parsed.data.body,
      createdAt: this.deps.clock(),
    });
    return ok({ questionId: question.id });
  }

  /** Askers revise their discussion questions; moderators revise FAQ entries. */
  async updateQuestion(
    viewer: Viewer,
    questionId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    const question = await this.visibleQuestion(questionId);
    if (!question) return err({ kind: "not_found" });
    const allowed =
      question.kind === "discussion"
        ? question.authorId === viewer.id
        : can(viewer.role, "faq:manage");
    if (!allowed) return err({ kind: "forbidden" });

    const parsed = (question.kind === "faq" ? faqQuestionSchema : editQuestionSchema).safeParse(
      input,
    );
    if (!parsed.success) return err(validation(parsed.error));
    await this.deps.qa.updateQuestion(question.id, {
      ...parsed.data,
      updatedAt: this.deps.clock(),
    });
    return ok({ questionId: question.id });
  }

  async removeQuestion(
    viewer: Viewer,
    questionId: string,
  ): Promise<Result<{ courseId: string }, QaFailure>> {
    const question = await this.visibleQuestion(questionId);
    if (!question) return err({ kind: "not_found" });
    if (question.kind !== "discussion" || question.authorId !== viewer.id) {
      return err({ kind: "forbidden" });
    }
    await this.deps.qa.updateQuestion(question.id, {
      visibility: "removed",
      updatedAt: this.deps.clock(),
    });
    return ok({ courseId: question.courseId });
  }

  /**
   * Moves a discussion question into the FAQ. Its author, answers and votes stay with it,
   * so nothing is duplicated and attribution is preserved.
   */
  async promoteToFaq(
    viewer: Viewer,
    questionId: string,
  ): Promise<Result<{ questionId: string; courseId: string }, QaFailure>> {
    if (!can(viewer.role, "faq:manage")) return err({ kind: "forbidden" });
    const question = await this.visibleQuestion(questionId);
    if (!question || question.kind !== "discussion") return err({ kind: "not_found" });
    const now = this.deps.clock();
    await this.deps.qa.updateQuestion(question.id, {
      kind: "faq",
      promotedAt: now,
      promotedById: viewer.id,
      updatedAt: now,
    });
    return ok({ questionId: question.id, courseId: question.courseId });
  }

  /** Only the asker chooses (or clears) the accepted answer of a discussion question. */
  async setAcceptedAnswer(
    viewer: Viewer,
    questionId: string,
    answerId: string | null,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    const question = await this.visibleQuestion(questionId);
    if (!question || question.kind !== "discussion") return err({ kind: "not_found" });
    if (question.authorId !== viewer.id) return err({ kind: "forbidden" });
    if (answerId) {
      const answer = await this.deps.qa.getAnswer(answerId);
      if (!answer || answer.questionId !== question.id || answer.visibility !== "visible") {
        return err({ kind: "not_found" });
      }
    }
    await this.deps.qa.updateQuestion(question.id, {
      acceptedAnswerId: answerId,
      acceptedAt: answerId ? this.deps.clock() : null,
    });
    return ok({ questionId: question.id });
  }

  // ---------------------------------------------------------------- answers & replies

  async answer(
    viewer: Viewer,
    questionId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string; answerId: string }, QaFailure>> {
    if (!can(viewer.role, "content:create")) return err({ kind: "forbidden" });
    const question = await this.visibleQuestion(questionId);
    if (!question) return err({ kind: "not_found" });
    if (question.lockedAt) return err({ kind: "locked" });
    const parsed = answerSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    if (!(await this.offeringBelongs(question.courseId, parsed.data.offeringId))) {
      return err({
        kind: "validation",
        fieldErrors: { offeringId: ["Choose a semester from the list."] },
      });
    }
    const limited = this.consumePostLimit(viewer);
    if (limited) return err(limited);

    const answer = await this.deps.qa.createAnswer({
      questionId: question.id,
      authorId: viewer.id,
      body: parsed.data.body,
      offeringId: parsed.data.offeringId,
      createdAt: this.deps.clock(),
    });
    return ok({ questionId: question.id, answerId: answer.id });
  }

  async updateAnswer(
    viewer: Viewer,
    answerId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    const answer = await this.visibleAnswer(answerId);
    if (!answer) return err({ kind: "not_found" });
    if (answer.authorId !== viewer.id) return err({ kind: "forbidden" });
    const parsed = editAnswerSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    await this.deps.qa.updateAnswer(answer.id, {
      body: parsed.data.body,
      updatedAt: this.deps.clock(),
    });
    return ok({ questionId: answer.questionId });
  }

  async removeAnswer(
    viewer: Viewer,
    answerId: string,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    const answer = await this.visibleAnswer(answerId);
    if (!answer) return err({ kind: "not_found" });
    if (answer.authorId !== viewer.id) return err({ kind: "forbidden" });
    await this.deps.qa.updateAnswer(answer.id, {
      visibility: "removed",
      updatedAt: this.deps.clock(),
    });
    const question = await this.deps.qa.getQuestion(answer.questionId);
    if (question?.acceptedAnswerId === answer.id) {
      await this.deps.qa.updateQuestion(question.id, { acceptedAnswerId: null, acceptedAt: null });
    }
    return ok({ questionId: answer.questionId });
  }

  async reply(
    viewer: Viewer,
    answerId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    if (!can(viewer.role, "content:create")) return err({ kind: "forbidden" });
    const answer = await this.visibleAnswer(answerId);
    if (!answer) return err({ kind: "not_found" });
    if ((await this.deps.qa.getQuestion(answer.questionId))?.lockedAt) {
      return err({ kind: "locked" });
    }
    const parsed = replySchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    const limited = this.consumePostLimit(viewer);
    if (limited) return err(limited);

    await this.deps.qa.createReply({
      answerId: answer.id,
      authorId: viewer.id,
      body: parsed.data.body,
      createdAt: this.deps.clock(),
    });
    return ok({ questionId: answer.questionId });
  }

  async updateReply(
    viewer: Viewer,
    replyId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    const located = await this.visibleReply(replyId);
    if (!located) return err({ kind: "not_found" });
    if (located.reply.authorId !== viewer.id) return err({ kind: "forbidden" });
    const parsed = replySchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    await this.deps.qa.updateReply(located.reply.id, {
      body: parsed.data.body,
      updatedAt: this.deps.clock(),
    });
    return ok({ questionId: located.answer.questionId });
  }

  async removeReply(
    viewer: Viewer,
    replyId: string,
  ): Promise<Result<{ questionId: string }, QaFailure>> {
    const located = await this.visibleReply(replyId);
    if (!located) return err({ kind: "not_found" });
    if (located.reply.authorId !== viewer.id) return err({ kind: "forbidden" });
    await this.deps.qa.updateReply(located.reply.id, {
      visibility: "removed",
      updatedAt: this.deps.clock(),
    });
    return ok({ questionId: located.answer.questionId });
  }

  // ---------------------------------------------------------------- votes

  /** Idempotent: sets the viewer's vote. Discussion questions, answers and replies only. */
  async setVote(
    viewer: Viewer,
    targetType: QaVoteTarget,
    targetId: string,
    on: boolean,
  ): Promise<Result<{ voteCount: number; voted: boolean }, QaVoteFailure>> {
    if (!can(viewer.role, "content:vote")) return err("forbidden");
    const authorId = await this.votableAuthor(targetType, targetId);
    if (!authorId) return err("not_found");
    if (authorId === viewer.id) return err("own_content");

    await this.deps.votes.setVote({
      targetType,
      targetId,
      voterId: viewer.id,
      on,
      at: this.deps.clock(),
    });
    const state = await this.voteState(viewer, targetType, [targetId]);
    return ok({ voteCount: state.counts.get(targetId) ?? 0, voted: state.voted.has(targetId) });
  }

  // ---------------------------------------------------------------- helpers

  private async votableAuthor(targetType: QaVoteTarget, targetId: string): Promise<string | null> {
    if (targetType === "question") {
      const question = await this.visibleQuestion(targetId);
      return question?.kind === "discussion" ? question.authorId : null;
    }
    if (targetType === "answer") return (await this.visibleAnswer(targetId))?.authorId ?? null;
    return (await this.visibleReply(targetId))?.reply.authorId ?? null;
  }

  private async visibleQuestion(id: string): Promise<Question | null> {
    const question = await this.deps.qa.getQuestion(id);
    return question?.visibility === "visible" ? question : null;
  }

  private async visibleAnswer(id: string): Promise<Answer | null> {
    const answer = await this.deps.qa.getAnswer(id);
    if (!answer || answer.visibility !== "visible") return null;
    return (await this.visibleQuestion(answer.questionId)) ? answer : null;
  }

  private async visibleReply(id: string): Promise<{ reply: Reply; answer: Answer } | null> {
    const reply = await this.deps.qa.getReply(id);
    if (!reply || reply.visibility !== "visible") return null;
    const answer = await this.visibleAnswer(reply.answerId);
    return answer ? { reply, answer } : null;
  }

  private async offeringBelongs(courseId: string, offeringId: string | null): Promise<boolean> {
    if (!offeringId) return true;
    return (await this.deps.catalog.getOffering(offeringId))?.courseId === courseId;
  }

  private async periodLabels(courseId: string): Promise<Map<string, string>> {
    const [offerings, periods] = await Promise.all([
      this.deps.catalog.listOfferings(courseId),
      this.deps.catalog.listPeriods(),
    ]);
    const periodLabel = new Map(periods.map((period) => [period.id, period.label]));
    return new Map(
      offerings.flatMap((offering) => {
        const label = periodLabel.get(offering.periodId);
        return label ? [[offering.id, label] as const] : [];
      }),
    );
  }

  private async authorNames(ids: readonly string[]): Promise<Map<string, AuthorInfo>> {
    const accounts = await this.deps.accounts.listByIds([...new Set(ids)]);
    return new Map(
      accounts.map((account) => [
        account.id,
        {
          name: account.displayName,
          profileId: account.status === "active" ? account.publicId : null,
        },
      ]),
    );
  }

  /** Which of these items the viewer has an open report on. */
  private async reportedBy(viewer: Viewer, type: ContentType, ids: readonly string[]) {
    return ids.length
      ? this.deps.reports.listReportedTargets(viewer.id, type, ids)
      : new Set<string>();
  }

  private safety(viewer: Viewer, isOwn: boolean, reported: ReadonlySet<string>, id: string) {
    const canModerate = can(viewer.role, "moderation:act");
    return {
      canReport: !isOwn && !canModerate && can(viewer.role, "content:report"),
      viewerReported: reported.has(id),
      canModerate,
    };
  }

  private async voteState(viewer: Viewer, targetType: VoteTargetType, ids: readonly string[]) {
    const [counts, voted] = await Promise.all([
      this.deps.votes.countVotes(targetType, ids),
      this.deps.votes.listVotedTargets(targetType, viewer.id, ids),
    ]);
    return { counts, voted };
  }

  private async answerViews(
    viewer: Viewer,
    answers: Answer[],
    labels: Map<string, string>,
    names: AuthorMap,
    acceptedId: string | null,
    repliesByAnswer: Map<string, ReplyView[]>,
    locked = false,
  ): Promise<AnswerView[]> {
    const ids = answers.map((answer) => answer.id);
    const [{ counts, voted }, reported] = await Promise.all([
      this.voteState(viewer, "answer", ids),
      this.reportedBy(viewer, "answer", ids),
    ]);
    const canCreate = can(viewer.role, "content:create");
    const canVote = can(viewer.role, "content:vote");
    return answers.map((answer) => {
      const removed = answer.visibility !== "visible";
      const isOwn = !removed && answer.authorId === viewer.id;
      return {
        id: answer.id,
        body: removed ? null : answer.body,
        removed,
        authorName: removed ? null : nameOf(names, answer.authorId),
        authorAnimal: removed ? null : animalOf(names, answer.authorId),
        authorProfileId: removed ? null : profileOf(names, answer.authorId),
        ...this.safety(viewer, isOwn || removed, reported, answer.id),
        createdAt: answer.createdAt,
        edited: !removed && answer.updatedAt.getTime() > answer.createdAt.getTime(),
        periodLabel: answer.offeringId ? (labels.get(answer.offeringId) ?? null) : null,
        voteCount: removed ? 0 : (counts.get(answer.id) ?? 0),
        viewerHasVoted: voted.has(answer.id),
        canVote: !removed && canVote && answer.authorId !== viewer.id,
        isOwn,
        isAccepted: !removed && answer.id === acceptedId,
        isTopVoted: false,
        canReply: !removed && canCreate && !locked,
        replies: repliesByAnswer.get(answer.id) ?? [],
      };
    });
  }

  private async replyViews(
    viewer: Viewer,
    replies: Reply[],
    names: AuthorMap,
  ): Promise<ReplyView[]> {
    const ids = replies.map((reply) => reply.id);
    const [{ counts, voted }, reported] = await Promise.all([
      this.voteState(viewer, "reply", ids),
      this.reportedBy(viewer, "reply", ids),
    ]);
    const canVote = can(viewer.role, "content:vote");
    return replies.map((reply) => ({
      id: reply.id,
      body: reply.body,
      authorName: nameOf(names, reply.authorId),
      authorAnimal: animalOf(names, reply.authorId),
      authorProfileId: profileOf(names, reply.authorId),
      ...this.safety(viewer, reply.authorId === viewer.id, reported, reply.id),
      createdAt: reply.createdAt,
      edited: reply.updatedAt.getTime() > reply.createdAt.getTime(),
      voteCount: counts.get(reply.id) ?? 0,
      viewerHasVoted: voted.has(reply.id),
      canVote: canVote && reply.authorId !== viewer.id,
      isOwn: reply.authorId === viewer.id,
    }));
  }

  private consumePostLimit(viewer: Viewer): QaFailure | null {
    const decision = this.deps.postLimiter.consume(`post:${viewer.id}`);
    if (decision.allowed) return null;
    return {
      kind: "rate_limited",
      retryAfterSeconds: Math.max(1, Math.ceil(decision.retryAfterMs / 1000)),
    };
  }
}

/** Flags the first of several ranked answers as top voted, if it has any votes. */
function markTopVoted(ranked: AnswerView[]): AnswerView[] {
  return ranked.map((view, index) => ({
    ...view,
    isTopVoted: index === 0 && ranked.length > 1 && view.voteCount > 0,
  }));
}

function validation(error: z.ZodError): QaFailure {
  return { kind: "validation", fieldErrors: z.flattenError(error).fieldErrors };
}
