import { createMockStore } from "@/server/adapters/mock";
import { createServices } from "@/server/compose";
import type { AppConfig } from "@/server/load-config";

export const TEST_CONFIG: AppConfig = {
  env: "test",
  dataAdapter: "mock",
  authProvider: "mock",
  mailer: "mock",
  fileStorage: "mock",
  fileStorageDir: null,
  allowedEmailDomains: ["student.ius.edu.ba"],
  appUrl: "http://localhost:3000",
  usesMockData: true,
  usesFictionalData: true,
  secureCookies: false,
};

/** Fresh, isolated services with a controllable clock. */
export function setupServices(start = "2026-11-29T10:00:00.000Z") {
  let now = new Date(start);
  const clock = () => new Date(now.getTime());
  const store = createMockStore();
  const services = createServices(TEST_CONFIG, { store, clock, leaderboardCacheTtlMs: 0 });
  if (!services.dev) throw new Error("Dev tools should exist in tests");
  const dev = services.dev;

  return {
    services,
    store,
    dev,
    advance(ms: number) {
      now = new Date(now.getTime() + ms);
    },
    /** Token from the newest link sent to `email`, if any. */
    async latestToken(email: string): Promise<string | null> {
      const message = (await dev.listMailbox()).find((mail) => mail.to === email);
      const link = message?.links.find((href) => href.includes("/verify?token="));
      return link ? new URL(link).searchParams.get("token") : null;
    },
    async latestMail(email: string) {
      return (await dev.listMailbox()).find((mail) => mail.to === email) ?? null;
    },
  };
}

export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;

export function validRegistration(overrides: Record<string, unknown> = {}) {
  return {
    displayName: "Amina Hodžić",
    email: "amina.hodzic@student.ius.edu.ba",
    programId: "prg_ce",
    yearOfStudy: "2",
    acceptGuidelines: "on",
    ...overrides,
  };
}
