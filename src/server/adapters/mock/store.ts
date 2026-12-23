import "server-only";
import type {
  AcademicPeriod,
  Course,
  CourseOffering,
  CourseOverview,
  CourseWeek,
  Faculty,
  Instructor,
  Program,
} from "@/domain/catalog";
import type { Account, UserId } from "@/domain/identity";
import type { AuditEntry, Report } from "@/domain/moderation";
import type { Note } from "@/domain/notes";
import type { Answer, Question, Reply } from "@/domain/qa";
import type { DifficultyRating } from "@/domain/ratings";
import type {
  DevMailboxEntry,
  MagicLinkPurpose,
  PendingRegistration,
  StoredObject,
  VoteTargetType,
} from "@/server/ports";
import { buildSeed, type MockSeed } from "./seed";

export interface MagicLinkRecord {
  email: string;
  purpose: MagicLinkPurpose;
  pendingRegistration: PendingRegistration | null;
  redirectTo: string | null;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
}

export interface SessionRecord {
  userId: UserId;
  createdAt: Date;
  expiresAt: Date;
}

export interface FollowRecord {
  userId: UserId;
  courseId: string;
  createdAt: Date;
}

export interface VoteRecord {
  targetType: VoteTargetType;
  targetId: string;
  voterId: UserId;
  createdAt: Date;
}

/** In-memory state behind every mock adapter. Lost when the server restarts. */
export interface MockStore {
  faculties: Map<string, Faculty>;
  programs: Map<string, Program>;
  instructors: Map<string, Instructor>;
  periods: Map<string, AcademicPeriod>;
  courses: Map<string, Course>;
  offerings: Map<string, CourseOffering>;
  weeks: Map<string, CourseWeek>;
  accounts: Map<UserId, Account>;
  /** Keyed by token hash. */
  magicLinks: Map<string, MagicLinkRecord>;
  /** Keyed by token hash. */
  sessions: Map<string, SessionRecord>;
  /** Newest first. */
  mailbox: DevMailboxEntry[];
  notes: Map<string, Note>;
  /** Keyed by `voteKey()`: one entry per (target, voter), like a unique constraint. */
  votes: Map<string, VoteRecord>;
  /** Keyed by storage key. */
  files: Map<string, StoredObject>;
  /** Keyed by offering ID. */
  overviews: Map<string, CourseOverview>;
  questions: Map<string, Question>;
  answers: Map<string, Answer>;
  replies: Map<string, Reply>;
  /** Keyed by `ratingKey()`: one entry per (rater, offering, instructor). */
  ratings: Map<string, DifficultyRating>;
  /** Keyed by `followKey()`: one entry per (student, course). */
  follows: Map<string, FollowRecord>;
  /** When each student last opened Home. */
  activitySeen: Map<UserId, Date>;
  reports: Map<string, Report>;
  /** Oldest first; never edited. */
  audit: AuditEntry[];
}

export function followKey(userId: UserId, courseId: string): string {
  return `${userId}:${courseId}`;
}

export function ratingKey(offeringId: string, instructorId: string, raterId: UserId): string {
  return `${offeringId}:${instructorId}:${raterId}`;
}

export function voteKey(targetType: VoteTargetType, targetId: string, voterId: UserId): string {
  return `${targetType}:${targetId}:${voterId}`;
}

function byId<T extends { id: string }>(items: readonly T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]));
}

export function createMockStore(seed: MockSeed = buildSeed()): MockStore {
  return {
    faculties: byId(seed.faculties),
    programs: byId(seed.programs),
    instructors: byId(seed.instructors),
    periods: byId(seed.periods),
    courses: byId(seed.courses),
    offerings: byId(seed.offerings),
    weeks: byId(seed.weeks),
    accounts: byId(seed.accounts),
    magicLinks: new Map(),
    sessions: new Map(),
    mailbox: [],
    notes: byId(seed.notes),
    votes: new Map(
      seed.votes.map((vote) => [voteKey(vote.targetType, vote.targetId, vote.voterId), vote]),
    ),
    files: new Map(
      seed.files.map((file) => [file.key, { bytes: file.bytes, contentType: file.contentType }]),
    ),
    overviews: new Map(seed.overviews.map((overview) => [overview.offeringId, overview])),
    questions: byId(seed.questions),
    answers: byId(seed.answers),
    replies: byId(seed.replies),
    ratings: new Map(
      seed.ratings.map((rating) => [
        ratingKey(rating.offeringId, rating.instructorId, rating.raterId),
        rating,
      ]),
    ),
    follows: new Map(
      seed.follows.map((follow) => [followKey(follow.userId, follow.courseId), follow]),
    ),
    activitySeen: new Map(),
    reports: byId(seed.reports),
    audit: [...seed.audit],
  };
}

/** Bump when the store shape changes, so a running dev server starts a fresh store. */
const STORE_VERSION = 4;
const globalForMock = globalThis as typeof globalThis & {
  __fenspaceMockStore?: { version: number; store: MockStore };
};

/**
 * One store per server process. Kept on `globalThis` so it survives hot reloads in
 * development and is shared by every route, action and handler.
 */
export function getSharedMockStore(): MockStore {
  if (globalForMock.__fenspaceMockStore?.version !== STORE_VERSION) {
    globalForMock.__fenspaceMockStore = { version: STORE_VERSION, store: createMockStore() };
  }
  return globalForMock.__fenspaceMockStore.store;
}

/** Adapters hand out copies, like a real database would, so callers can't mutate state. */
export function clone<T>(value: T): T {
  return structuredClone(value);
}
