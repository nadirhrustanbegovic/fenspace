import "server-only";
import { avatarAnimalFor, type AvatarAnimal } from "@/domain/avatars";
import type { Viewer } from "@/domain/identity";
import { profileHref } from "@/domain/profiles";
import { answerHref, questionPageHref } from "@/lib/hrefs";
import type { Clock } from "@/server/clock";
import type {
  AccountRepository,
  ActivityRepository,
  CatalogRepository,
  CourseActivity,
  FollowRepository,
  PersonalActivity,
} from "@/server/ports";
import { ContentLocator } from "./content-locator";

export const RECENT_ACTIVITY_LIMIT = 12;
export const PERSONAL_ACTIVITY_LIMIT = 8;

export type ActivityKind = CourseActivity["kind"] | PersonalActivity["kind"];

/** One line of activity, e.g. "Lena Sample shared “Week 3 summary” · CSX 101". */
export interface ActivityItemView {
  key: string;
  kind: ActivityKind;
  actorName: string;
  actorAnimal: AvatarAnimal | null;
  actorProfileHref: string | null;
  /** The note or question title. */
  subject: string;
  courseCode: string;
  href: string;
  at: Date;
  /** Newer than the viewer's previous visit to Home. */
  isNew: boolean;
}

export interface HomeActivity {
  /** New notes, questions and answers in the courses the viewer follows. */
  recent: ActivityItemView[];
  /** Answers to the viewer's questions, replies to their answers, accepted answers. */
  forYou: ActivityItemView[];
  followsCourses: boolean;
  /** When this was computed; Home marks activity up to here as seen. */
  computedAt: Date;
}

export interface ActivityServiceDeps {
  activity: ActivityRepository;
  follows: FollowRepository;
  accounts: AccountRepository;
  catalog: CatalogRepository;
  clock: Clock;
}

/** Recent activity on Home (D-40): derived from the content, never stored separately. */
export class ActivityService {
  constructor(private readonly deps: ActivityServiceDeps) {}

  async getHomeActivity(viewer: Viewer): Promise<HomeActivity> {
    const computedAt = this.deps.clock();
    const courseIds = await this.deps.follows.listFollowedCourseIds(viewer.id);
    const [recent, personal, seenAt] = await Promise.all([
      courseIds.length
        ? this.deps.activity.listCourseActivity(courseIds, {
            limit: RECENT_ACTIVITY_LIMIT,
            excludeAuthorId: viewer.id,
          })
        : Promise.resolve([]),
      this.deps.activity.listPersonalActivity(viewer.id, { limit: PERSONAL_ACTIVITY_LIMIT }),
      this.deps.activity.getSeenAt(viewer.id),
    ]);

    const actorIds = [
      ...recent.map((item) => item.authorId),
      ...personal.map((item) => item.actorId),
    ];
    const accounts = new Map(
      (await this.deps.accounts.listByIds([...new Set(actorIds)])).map((account) => [
        account.id,
        account,
      ]),
    );
    const locator = new ContentLocator(this.deps.catalog);
    const actor = (id: string) => {
      const account = accounts.get(id);
      return {
        actorName: account?.displayName ?? "Former student",
        actorAnimal: account ? avatarAnimalFor(id) : null,
        actorProfileHref: account?.status === "active" ? profileHref(account.publicId) : null,
      };
    };
    const isNew = (at: Date) => seenAt === null || at.getTime() > seenAt.getTime();

    const recentViews = await Promise.all(
      recent.map(async (item): Promise<ActivityItemView> => {
        const base = {
          key: `${item.kind}:${item.id}`,
          kind: item.kind,
          ...actor(item.authorId),
          courseCode: await locator.courseCode(item.courseId),
          at: item.at,
          isNew: isNew(item.at),
        };
        switch (item.kind) {
          case "note":
            return { ...base, subject: item.title, href: await locator.noteHref(item) };
          case "question":
            return { ...base, subject: item.title, href: questionPageHref(item.id) };
          case "answer":
            return {
              ...base,
              subject: item.questionTitle,
              href: answerHref(item.questionId, item.id),
            };
        }
      }),
    );
    const personalViews = await Promise.all(
      personal.map(async (item): Promise<ActivityItemView> => ({
        key: `${item.kind}:${item.id}`,
        kind: item.kind,
        ...actor(item.actorId),
        subject: item.questionTitle,
        courseCode: await locator.courseCode(item.courseId),
        href: questionPageHref(item.questionId),
        at: item.at,
        isNew: isNew(item.at),
      })),
    );

    return {
      recent: recentViews,
      forYou: personalViews,
      followsCourses: courseIds.length > 0,
      computedAt,
    };
  }

  /**
   * Marks activity up to `upTo` (when Home was rendered) as seen. Never moves backwards and
   * never past the current time, whatever the browser sends.
   */
  async markSeen(viewer: Viewer, upTo: Date): Promise<void> {
    const now = this.deps.clock();
    if (Number.isNaN(upTo.getTime())) return;
    const at = upTo.getTime() > now.getTime() ? now : upTo;
    const previous = await this.deps.activity.getSeenAt(viewer.id);
    if (previous && previous.getTime() >= at.getTime()) return;
    await this.deps.activity.setSeenAt(viewer.id, at);
  }
}
