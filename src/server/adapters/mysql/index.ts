import "server-only";
import type {
  AccountRepository,
  ActivityRepository,
  AuditLog,
  AuthorContentRepository,
  CatalogRepository,
  ContributionRepository,
  FollowRepository,
  NoteRepository,
  QaRepository,
  RatingRepository,
  ReportRepository,
  SearchRepository,
  VoteRepository,
} from "@/server/ports";
import { MysqlActivityRepository } from "./activity-repository";
import { MysqlAuditLog } from "./audit-log";
import { MysqlAuthorContentRepository } from "./author-content-repository";
import { MysqlFollowRepository } from "./follow-repository";
import { MysqlReportRepository } from "./report-repository";
import { MysqlSearchRepository } from "./search-repository";
import { MysqlAccountRepository } from "./account-repository";
import { MysqlCatalogRepository } from "./catalog-repository";
import { MysqlContributionRepository } from "./contribution-repository";
import { Db, type Pool } from "./db";
import { MysqlNoteRepository } from "./note-repository";
import { MysqlQaRepository } from "./qa-repository";
import { MysqlRatingRepository } from "./rating-repository";
import { MysqlVoteRepository } from "./vote-repository";

export { getSharedPool, type Pool } from "./db";

export interface MysqlAdapters {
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
}

/** How long catalog data (courses, semesters, offerings...) is reused before re-reading it. */
export const DEFAULT_CATALOG_CACHE_TTL_MS = 60_000;

/** Repositories backed by the team's MySQL database (schema: db/base-schema.sql + db/migrations). */
export function createMysqlAdapters(options: {
  pool: Pool;
  catalogCacheTtlMs?: number;
}): MysqlAdapters {
  const db = new Db(options.pool);
  return {
    accounts: new MysqlAccountRepository(db),
    catalog: new MysqlCatalogRepository(db, {
      cacheTtlMs: options.catalogCacheTtlMs ?? DEFAULT_CATALOG_CACHE_TTL_MS,
    }),
    notes: new MysqlNoteRepository(db),
    votes: new MysqlVoteRepository(db),
    qa: new MysqlQaRepository(db),
    ratings: new MysqlRatingRepository(db),
    contributions: new MysqlContributionRepository(db),
    follows: new MysqlFollowRepository(db),
    activity: new MysqlActivityRepository(db),
    search: new MysqlSearchRepository(db),
    authorContent: new MysqlAuthorContentRepository(db),
    reports: new MysqlReportRepository(db),
    audit: new MysqlAuditLog(db),
  };
}
