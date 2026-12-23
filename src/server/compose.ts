import "server-only";
import { LocalFileStorage } from "@/server/adapters/local/file-storage";
import { createMockAdapters, createMockDevSignIn, type MockStore } from "@/server/adapters/mock";
import { createMysqlAdapters, getSharedPool, type Pool } from "@/server/adapters/mysql";
import { systemClock, type Clock } from "./clock";
import { getDatabaseUrl } from "./config";
import type { AppConfig } from "./load-config";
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
} from "./ports";
import { createMemoryRateLimiter } from "./rate-limit";
import { ActivityService } from "./services/activity-service";
import { AdminService } from "./services/admin-service";
import { AuthService } from "./services/auth-service";
import { CatalogAdminService } from "./services/catalog-admin-service";
import { CatalogService } from "./services/catalog-service";
import { ContributorService } from "./services/contributor-service";
import { CourseService } from "./services/course-service";
import { DevService } from "./services/dev-service";
import { ModerationService } from "./services/moderation-service";
import { NotesService } from "./services/notes-service";
import { ProfileService } from "./services/profile-service";
import { QaService } from "./services/qa-service";
import { RatingService } from "./services/rating-service";
import { SearchService } from "./services/search-service";

export interface Services {
  config: AppConfig;
  auth: AuthService;
  catalog: CatalogService;
  courses: CourseService;
  notes: NotesService;
  qa: QaService;
  ratings: RatingService;
  contributors: ContributorService;
  activity: ActivityService;
  profiles: ProfileService;
  search: SearchService;
  moderation: ModerationService;
  admin: AdminService;
  catalogAdmin: CatalogAdminService;
  /** Development tools; null unless mock auth is active outside production. */
  dev: DevService | null;
}

export interface CompositionOverrides {
  /** In-memory store for mock data, or for development sign-in with a real database. */
  store?: MockStore;
  clock?: Clock;
  /** MySQL connection pool and catalog cache lifetime (tests use their own database). */
  mysql?: { pool: Pool; catalogCacheTtlMs?: number };
  /** How long Top Contributors rankings are reused; tests pass 0. */
  leaderboardCacheTtlMs?: number;
}

interface Adapters {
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
  devTools: DevTools | null;
}

/** Per-address limit for emailed links (registration and sign-in combined). */
const LINK_REQUESTS_PER_WINDOW = 5;
const LINK_REQUEST_WINDOW_MS = 15 * 60 * 1000;
/** Per-student upload limit. */
const UPLOADS_PER_WINDOW = 10;
const UPLOAD_WINDOW_MS = 60 * 60 * 1000;
/** Per-student limit for questions, answers and replies combined. */
const POSTS_PER_WINDOW = 30;
const POST_WINDOW_MS = 60 * 60 * 1000;
/** Per-student limit for reports. */
const REPORTS_PER_WINDOW = 10;
const REPORT_WINDOW_MS = 60 * 60 * 1000;
/** Top Contributors is recomputed at most once a minute. */
const LEADERBOARD_CACHE_TTL_MS = 60 * 1000;

/**
 * Composition root: the only place that knows which adapters exist. Adding the real
 * database integration means adding a case here and nothing in the UI or services.
 */
export function createServices(config: AppConfig, overrides: CompositionOverrides = {}): Services {
  const clock = overrides.clock ?? systemClock;
  const adapters = createAdapters(config, clock, overrides);

  const auth = new AuthService({
    accounts: adapters.accounts,
    catalog: adapters.catalog,
    gateway: adapters.authGateway,
    mailer: adapters.mailer,
    rateLimiter: createMemoryRateLimiter({
      limit: LINK_REQUESTS_PER_WINDOW,
      windowMs: LINK_REQUEST_WINDOW_MS,
      clock,
    }),
    clock,
    allowedEmailDomains: config.allowedEmailDomains,
    appUrl: config.appUrl,
  });

  const notes = new NotesService({
    notes: adapters.notes,
    votes: adapters.votes,
    accounts: adapters.accounts,
    catalog: adapters.catalog,
    storage: adapters.fileStorage,
    reports: adapters.reports,
    clock,
    uploadLimiter: createMemoryRateLimiter({
      limit: UPLOADS_PER_WINDOW,
      windowMs: UPLOAD_WINDOW_MS,
      clock,
    }),
  });

  const contributors = new ContributorService({
    contributions: adapters.contributions,
    accounts: adapters.accounts,
    catalog: adapters.catalog,
    clock,
    cacheTtlMs: overrides.leaderboardCacheTtlMs ?? LEADERBOARD_CACHE_TTL_MS,
  });

  const devAllowed =
    config.env !== "production" && config.authProvider === "mock" && adapters.devTools !== null;

  return {
    config,
    auth,
    catalog: new CatalogService(adapters.catalog),
    courses: new CourseService({
      catalog: adapters.catalog,
      notes: adapters.notes,
      follows: adapters.follows,
      clock,
    }),
    notes,
    qa: new QaService({
      qa: adapters.qa,
      votes: adapters.votes,
      accounts: adapters.accounts,
      catalog: adapters.catalog,
      reports: adapters.reports,
      clock,
      postLimiter: createMemoryRateLimiter({
        limit: POSTS_PER_WINDOW,
        windowMs: POST_WINDOW_MS,
        clock,
      }),
    }),
    ratings: new RatingService({ catalog: adapters.catalog, ratings: adapters.ratings, clock }),
    contributors,
    activity: new ActivityService({
      activity: adapters.activity,
      follows: adapters.follows,
      accounts: adapters.accounts,
      catalog: adapters.catalog,
      clock,
    }),
    profiles: new ProfileService({
      accounts: adapters.accounts,
      authorContent: adapters.authorContent,
      follows: adapters.follows,
      catalog: adapters.catalog,
      qa: adapters.qa,
      audit: adapters.audit,
      contributors,
    }),
    search: new SearchService({
      search: adapters.search,
      catalog: adapters.catalog,
      qa: adapters.qa,
      accounts: adapters.accounts,
    }),
    moderation: new ModerationService({
      reports: adapters.reports,
      audit: adapters.audit,
      notes: adapters.notes,
      qa: adapters.qa,
      accounts: adapters.accounts,
      catalog: adapters.catalog,
      clock,
      reportLimiter: createMemoryRateLimiter({
        limit: REPORTS_PER_WINDOW,
        windowMs: REPORT_WINDOW_MS,
        clock,
      }),
    }),
    admin: new AdminService({
      accounts: adapters.accounts,
      audit: adapters.audit,
      catalog: adapters.catalog,
      clock,
    }),
    catalogAdmin: new CatalogAdminService({
      catalog: adapters.catalog,
      audit: adapters.audit,
      clock,
    }),
    dev:
      devAllowed && adapters.devTools
        ? new DevService({
            tools: adapters.devTools,
            gateway: adapters.authGateway,
            catalog: adapters.catalog,
          })
        : null,
  };
}

function createAdapters(
  config: AppConfig,
  clock: Clock,
  overrides: CompositionOverrides,
): Adapters {
  // Configuration guarantees that mock data comes with mock file storage and MySQL data with
  // local file storage. Sign-in and email are development mocks in both cases until the
  // production identity provider and mailer arrive (hardening milestone).
  switch (config.dataAdapter) {
    case "mock":
      return createMockAdapters({ clock, store: overrides.store });
    case "mysql": {
      if (!config.fileStorageDir) throw new Error("FENSPACE_FILE_STORAGE_DIR is not set.");
      const data = createMysqlAdapters({
        pool: overrides.mysql?.pool ?? getSharedPool(getDatabaseUrl()),
        catalogCacheTtlMs: overrides.mysql?.catalogCacheTtlMs,
      });
      return {
        ...data,
        ...createMockDevSignIn({ clock, store: overrides.store }),
        fileStorage: new LocalFileStorage(config.fileStorageDir),
      };
    }
    default: {
      const unsupported: never = config.dataAdapter;
      throw new Error(`Unsupported data adapter: ${String(unsupported)}`);
    }
  }
}
