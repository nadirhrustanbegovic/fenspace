import "server-only";
import { createMockAdapters, type MockStore } from "@/server/adapters/mock";
import { systemClock, type Clock } from "./clock";
import type { AppConfig } from "./load-config";
import type {
  AccountRepository,
  AuthGateway,
  CatalogRepository,
  DevTools,
  FileStorage,
  Mailer,
  NoteRepository,
  QaRepository,
  RatingRepository,
  VoteRepository,
} from "./ports";
import { createMemoryRateLimiter } from "./rate-limit";
import { AuthService } from "./services/auth-service";
import { CatalogService } from "./services/catalog-service";
import { CourseService } from "./services/course-service";
import { DevService } from "./services/dev-service";
import { NotesService } from "./services/notes-service";
import { QaService } from "./services/qa-service";
import { RatingService } from "./services/rating-service";

export interface Services {
  config: AppConfig;
  auth: AuthService;
  catalog: CatalogService;
  courses: CourseService;
  notes: NotesService;
  qa: QaService;
  ratings: RatingService;
  /** Development tools; null unless mock auth is active outside production. */
  dev: DevService | null;
}

export interface CompositionOverrides {
  store?: MockStore;
  clock?: Clock;
}

interface Adapters {
  accounts: AccountRepository;
  catalog: CatalogRepository;
  notes: NoteRepository;
  votes: VoteRepository;
  qa: QaRepository;
  ratings: RatingRepository;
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
    clock,
    uploadLimiter: createMemoryRateLimiter({
      limit: UPLOADS_PER_WINDOW,
      windowMs: UPLOAD_WINDOW_MS,
      clock,
    }),
  });

  const devAllowed =
    config.env !== "production" && config.authProvider === "mock" && adapters.devTools !== null;

  return {
    config,
    auth,
    catalog: new CatalogService(adapters.catalog),
    courses: new CourseService({ catalog: adapters.catalog, notes: adapters.notes, clock }),
    notes,
    qa: new QaService({
      qa: adapters.qa,
      votes: adapters.votes,
      accounts: adapters.accounts,
      catalog: adapters.catalog,
      clock,
      postLimiter: createMemoryRateLimiter({
        limit: POSTS_PER_WINDOW,
        windowMs: POST_WINDOW_MS,
        clock,
      }),
    }),
    ratings: new RatingService({ catalog: adapters.catalog, ratings: adapters.ratings, clock }),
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
  // Data, file storage, auth and mail adapters are configured separately; today only
  // the mock implementation of each exists, so they are created together.
  switch (config.dataAdapter) {
    case "mock":
      return createMockAdapters({ clock, store: overrides.store });
    default: {
      const unsupported: never = config.dataAdapter;
      throw new Error(`Unsupported data adapter: ${String(unsupported)}`);
    }
  }
}
