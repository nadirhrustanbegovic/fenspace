import "server-only";
import * as z from "zod";
import { avatarAnimalFor, type AvatarAnimal } from "@/domain/avatars";
import { yearOfStudyLabel, type Account, type Viewer } from "@/domain/identity";
import type { ContentType } from "@/domain/moderation";
import { isPublicId, PROFILE_LIST_LIMIT, profileUpdateSchema } from "@/domain/profiles";
import { err, ok, type Result } from "@/domain/result";
import { excerpt } from "@/domain/text";
import { answerHref, questionPageHref } from "@/lib/hrefs";
import type {
  AccountRepository,
  AuditLog,
  AuthorContentRepository,
  CatalogRepository,
  FollowRepository,
  QaRepository,
} from "@/server/ports";
import { ContentLocator } from "./content-locator";
import type { ContributorService, ContributorStanding } from "./contributor-service";

export interface ProfileContentItem {
  id: string;
  kind: "note" | "question" | "answer";
  /** Note or question title; for answers, the question they answer. */
  title: string;
  /** Answer text preview. */
  excerpt: string | null;
  courseCode: string;
  href: string;
  createdAt: Date;
  /** Set only on the student's own profile, for content a moderator hid. */
  hiddenReason: string | null;
  hidden: boolean;
}

export interface ProfileView {
  publicId: string;
  displayName: string;
  programName: string | null;
  yearLabel: string | null;
  animal: AvatarAnimal;
  isViewer: boolean;
  standing: ContributorStanding;
  notes: ProfileContentItem[];
  questions: ProfileContentItem[];
  answers: ProfileContentItem[];
}

export interface OwnProfileView extends ProfileView {
  programId: string;
  yearOfStudy: number | null;
  followedCourses: { id: string; code: string; title: string }[];
}

export type ProfileFailure =
  { kind: "validation"; fieldErrors: Record<string, string[] | undefined> } | { kind: "not_found" };

export interface ProfileServiceDeps {
  accounts: AccountRepository;
  authorContent: AuthorContentRepository;
  follows: FollowRepository;
  catalog: CatalogRepository;
  qa: QaRepository;
  audit: AuditLog;
  contributors: ContributorService;
}

/**
 * Student profiles (D-40). Public profiles show only display name, program, year, points and
 * visible contributions: never the email or account details.
 */
export class ProfileService {
  constructor(private readonly deps: ProfileServiceDeps) {}

  /** Another student's (or the viewer's own) public profile; null if unknown or suspended. */
  async getPublicProfile(viewer: Viewer, publicId: string): Promise<ProfileView | null> {
    if (!isPublicId(publicId)) return null;
    const account = await this.deps.accounts.findByPublicId(publicId);
    if (!account || account.status !== "active") return null;
    return this.build(viewer, account, false);
  }

  async getOwnProfile(viewer: Viewer): Promise<OwnProfileView | null> {
    const account = await this.deps.accounts.findById(viewer.id);
    if (!account) return null;
    const [profile, followedIds] = await Promise.all([
      this.build(viewer, account, true),
      this.deps.follows.listFollowedCourseIds(viewer.id),
    ]);
    const courses = (
      await Promise.all(followedIds.map((id) => this.deps.catalog.getCourse(id)))
    ).flatMap((course) =>
      course ? [{ id: course.id, code: course.code, title: course.title }] : [],
    );
    courses.sort((a, b) => a.code.localeCompare(b.code, "en"));
    return {
      ...profile,
      programId: account.programId,
      yearOfStudy: account.yearOfStudy,
      followedCourses: courses,
    };
  }

  /** Students change their program and year; the display name is corrected by an admin. */
  async updateProfile(viewer: Viewer, input: unknown): Promise<Result<null, ProfileFailure>> {
    const parsed = profileUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return err({ kind: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors });
    }
    if (!(await this.deps.catalog.getProgram(parsed.data.programId))) {
      return err({
        kind: "validation",
        fieldErrors: { programId: ["Choose your study program from the list."] },
      });
    }
    const updated = await this.deps.accounts.updateProfile(viewer.id, parsed.data);
    return updated ? ok(null) : err({ kind: "not_found" });
  }

  private async build(viewer: Viewer, account: Account, own: boolean): Promise<ProfileView> {
    const [content, program, standing] = await Promise.all([
      this.deps.authorContent.listByAuthor(account.id, {
        limit: PROFILE_LIST_LIMIT,
        includeHidden: own,
      }),
      this.deps.catalog.getProgram(account.programId),
      this.deps.contributors.getStanding(account.id),
    ]);
    const locator = new ContentLocator(this.deps.catalog);
    const reasons = own
      ? await this.hiddenReasons([
          ...content.notes.map((item) => ["note", item] as const),
          ...content.questions.map((item) => ["question", item] as const),
          ...content.answers.map((item) => ["answer", item] as const),
        ])
      : new Map<string, string>();
    const hiddenFields = (type: ContentType, item: { id: string; visibility: string }) => ({
      hidden: item.visibility === "hidden",
      hiddenReason:
        item.visibility === "hidden"
          ? (reasons.get(`${type}:${item.id}`) ?? "No reason given")
          : null,
    });

    const questionsOfAnswers = new Map(
      (
        await Promise.all(
          [...new Set(content.answers.map((answer) => answer.questionId))].map((id) =>
            this.deps.qa.getQuestion(id),
          ),
        )
      ).flatMap((question) => (question ? [[question.id, question] as const] : [])),
    );

    return {
      publicId: account.publicId,
      displayName: account.displayName,
      programName: program?.name ?? null,
      yearLabel: yearOfStudyLabel(account.yearOfStudy),
      animal: avatarAnimalFor(account.id),
      isViewer: account.id === viewer.id,
      standing,
      notes: await Promise.all(
        content.notes.map(async (note) => ({
          id: note.id,
          kind: "note" as const,
          title: note.title,
          excerpt: null,
          courseCode: await locator.courseCode(note.courseId),
          href: await locator.noteHref(note),
          createdAt: note.createdAt,
          ...hiddenFields("note", note),
        })),
      ),
      questions: await Promise.all(
        content.questions.map(async (question) => ({
          id: question.id,
          kind: "question" as const,
          title: question.title,
          excerpt: null,
          courseCode: await locator.courseCode(question.courseId),
          href: questionPageHref(question.id),
          createdAt: question.createdAt,
          ...hiddenFields("question", question),
        })),
      ),
      answers: (
        await Promise.all(
          content.answers.map(async (answer) => {
            const question = questionsOfAnswers.get(answer.questionId);
            if (!question) return null;
            return {
              id: answer.id,
              kind: "answer" as const,
              title: question.title,
              excerpt: excerpt(answer.body, 140),
              courseCode: await locator.courseCode(question.courseId),
              href: answerHref(question.id, answer.id),
              createdAt: answer.createdAt,
              ...hiddenFields("answer", answer),
            };
          }),
        )
      ).flatMap((item) => (item ? [item] : [])),
    };
  }

  /** Why a moderator hid each item, from the audit log, keyed "type:id". */
  private async hiddenReasons(
    items: (readonly [ContentType, { id: string; visibility: string }])[],
  ): Promise<Map<string, string>> {
    const reasons = new Map<string, string>();
    const byType = new Map<ContentType, string[]>();
    for (const [type, item] of items) {
      if (item.visibility === "hidden") byType.set(type, [...(byType.get(type) ?? []), item.id]);
    }
    await Promise.all(
      [...byType].map(async ([type, ids]) => {
        const latest = await this.deps.audit.latestFor(type, ids, "content.hide");
        for (const [id, entry] of latest) {
          if (entry.reason) reasons.set(`${type}:${id}`, entry.reason);
        }
      }),
    );
    return reasons;
  }
}
