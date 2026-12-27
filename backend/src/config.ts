// Reads the server settings from environment variables once, at startup.
// Copy .env.example to .env to change them. Nothing here is a secret.

export type Config = {
  environment: string;
  port: number;
  databaseFile: string;
  /** Private folder for uploaded note files (D-48). Git-ignored. */
  uploadsDir: string;
  allowedEmailDomains: string[];
  /** Address of the site in the browser, used in email links: "http://localhost:5173". */
  appUrl: string;
  /** Development tools (the dev mailbox) are on everywhere except production. */
  devTools: boolean;
  /** "demo" fills an empty database with fictional programs and demo accounts. */
  seed: "none" | "demo";
};

const APP_URL_PATTERN = /^https?:\/\/[^/\s]+$/;

export function loadConfig(): Config {
  const environment = process.env.FENSPACE_ENV ?? "development";

  const port = Number(process.env.PORT ?? "3001");
  if (!(port > 0 && port < 65536)) {
    throw new Error("PORT must be a number between 1 and 65535.");
  }

  const domains = (process.env.FENSPACE_ALLOWED_EMAIL_DOMAINS ?? "student.ius.edu.ba")
    .split(",")
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain) => domain !== "");
  if (domains.length === 0) {
    throw new Error("FENSPACE_ALLOWED_EMAIL_DOMAINS must list at least one domain.");
  }

  // Only the origin (scheme, host and port), without a trailing slash.
  const appUrl = (process.env.FENSPACE_APP_URL ?? "http://localhost:5173").replace(/\/+$/, "");
  if (!APP_URL_PATTERN.test(appUrl)) {
    throw new Error("FENSPACE_APP_URL must look like http://localhost:5173 (no path).");
  }

  const seed = process.env.FENSPACE_SEED ?? "none";
  if (seed !== "none" && seed !== "demo") {
    throw new Error('FENSPACE_SEED must be "none" or "demo".');
  }

  if (environment === "production") {
    // Sign-in links are only written to the development mailbox until the team chooses an
    // email service (open decision), so the API refuses to run as production for now.
    throw new Error("FENSpace can't run in production yet: no email service is configured.");
  }

  return {
    environment: environment,
    port: port,
    databaseFile: process.env.FENSPACE_DB_FILE ?? "data/fenspace.db",
    uploadsDir: process.env.FENSPACE_UPLOADS_DIR ?? "data/uploads",
    allowedEmailDomains: domains,
    appUrl: appUrl,
    devTools: true,
    seed: seed,
  };
}
