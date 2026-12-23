import "server-only";
import type { Clock } from "@/server/clock";
import type {
  AccountRepository,
  ActivityRepository,
  AuditLog,
  AuthGateway,
  AuthorContentRepository,
  CatalogRepository,
  ContributionRepository,
  DevTools,
  FileStorage,
  FollowRepository,
  Mailer,
  NoteRepository,
  QaRepository,
  RatingRepository,
  ReportRepository,
  SearchRepository,
  VoteRepository,
} from "@/server/ports";
import { MockActivityRepository } from "./activity-repository";
import { MockAuditLog } from "./audit-log";
import { MockAuthorContentRepository } from "./author-content-repository";
import { MockFollowRepository } from "./follow-repository";
import { MockReportRepository } from "./report-repository";
import { MockSearchRepository } from "./search-repository";
import { MockQaRepository } from "./qa-repository";
import { MockRatingRepository } from "./rating-repository";
import { MockAccountRepository } from "./account-repository";
import { MockAuthGateway } from "./auth-gateway";
import { MockCatalogRepository } from "./catalog-repository";
import { MockContributionRepository } from "./contribution-repository";
import { MockDevTools } from "./dev-tools";
import { MockFileStorage } from "./file-storage";
import { MockMailer } from "./mailer";
import { MockNoteRepository } from "./note-repository";
import { getSharedMockStore, type MockStore } from "./store";
import { MockVoteRepository } from "./vote-repository";

export { createMockStore, type MockStore } from "./store";

export interface MockAdapters {
  accounts: AccountRepository;
  catalog: CatalogRepository;
  notes: NoteRepository;
  votes: VoteRepository;
  qa: QaRepository;
  ratings: RatingRepository;
  contributions: ContributionRepository;
  follows: FollowRepository;
  activity: ActivityRepository;
  search: SearchRepository;
  authorContent: AuthorContentRepository;
  reports: ReportRepository;
  audit: AuditLog;
  fileStorage: FileStorage;
  authGateway: AuthGateway;
  mailer: Mailer;
  devTools: DevTools;
}

/**
 * DEVELOPMENT ONLY: in-memory sign-in links and sessions, the dev mailbox and dev tools,
 * for use with a real data source until the production identity provider and mailer exist.
 * No demo accounts are offered, because the real data source doesn't contain them.
 */
export function createMockDevSignIn(options: { clock: Clock; store?: MockStore }): {
  authGateway: AuthGateway;
  mailer: Mailer;
  devTools: DevTools;
} {
  const store = options.store ?? getSharedMockStore();
  return {
    authGateway: new MockAuthGateway(store, options.clock),
    mailer: new MockMailer(store, options.clock),
    devTools: new MockDevTools(store, false),
  };
}

/** Wires every mock adapter to one in-memory store (the shared per-process store by default). */
export function createMockAdapters(options: { clock: Clock; store?: MockStore }): MockAdapters {
  const store = options.store ?? getSharedMockStore();
  return {
    accounts: new MockAccountRepository(store),
    catalog: new MockCatalogRepository(store),
    notes: new MockNoteRepository(store),
    votes: new MockVoteRepository(store),
    qa: new MockQaRepository(store),
    ratings: new MockRatingRepository(store),
    contributions: new MockContributionRepository(store),
    follows: new MockFollowRepository(store),
    activity: new MockActivityRepository(store),
    search: new MockSearchRepository(store),
    authorContent: new MockAuthorContentRepository(store),
    reports: new MockReportRepository(store),
    audit: new MockAuditLog(store),
    fileStorage: new MockFileStorage(store),
    authGateway: new MockAuthGateway(store, options.clock),
    mailer: new MockMailer(store, options.clock),
    devTools: new MockDevTools(store),
  };
}
