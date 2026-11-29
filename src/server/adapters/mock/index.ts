import "server-only";
import type { Clock } from "@/server/clock";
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
} from "@/server/ports";
import { MockQaRepository } from "./qa-repository";
import { MockRatingRepository } from "./rating-repository";
import { MockAccountRepository } from "./account-repository";
import { MockAuthGateway } from "./auth-gateway";
import { MockCatalogRepository } from "./catalog-repository";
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
  fileStorage: FileStorage;
  authGateway: AuthGateway;
  mailer: Mailer;
  devTools: DevTools;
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
    fileStorage: new MockFileStorage(store),
    authGateway: new MockAuthGateway(store, options.clock),
    mailer: new MockMailer(store, options.clock),
    devTools: new MockDevTools(store),
  };
}
