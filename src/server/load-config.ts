import * as z from "zod";

/*
 * Pure configuration parsing (no `server-only`, no Next.js imports) so it can be used by
 * instrumentation, unit tests and the server alike. Application code should call
 * `getConfig()` from `./config` instead.
 */

export const DEPLOYMENT_ENVS = ["development", "test", "staging", "production"] as const;
export type DeploymentEnv = (typeof DEPLOYMENT_ENVS)[number];

const DOMAIN_PATTERN = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export const DATA_ADAPTERS = ["mock", "mysql"] as const;
export type DataAdapterName = (typeof DATA_ADAPTERS)[number];
export const FILE_STORAGES = ["mock", "local"] as const;
export type FileStorageName = (typeof FILE_STORAGES)[number];

const envSchema = z.object({
  FENSPACE_ENV: z.enum(DEPLOYMENT_ENVS, {
    error: `FENSPACE_ENV must be one of: ${DEPLOYMENT_ENVS.join(", ")}.`,
  }),
  FENSPACE_DATA_ADAPTER: z.enum(DATA_ADAPTERS, {
    error:
      'FENSPACE_DATA_ADAPTER is required: "mysql" (the team database) or "mock" (fictional data).',
  }),
  FENSPACE_AUTH_PROVIDER: z.enum(["mock"], {
    error: 'FENSPACE_AUTH_PROVIDER is required. The only provider so far is "mock".',
  }),
  FENSPACE_MAILER: z.enum(["mock"], {
    error: 'FENSPACE_MAILER is required. The only mailer so far is "mock".',
  }),
  FENSPACE_FILE_STORAGE: z.enum(FILE_STORAGES, {
    error:
      'FENSPACE_FILE_STORAGE is required: "local" (a private folder on disk) or "mock" (in memory).',
  }),
  FENSPACE_FILE_STORAGE_DIR: z.string().trim().optional(),
  FENSPACE_ALLOWED_EMAIL_DOMAINS: z
    .string({ error: "FENSPACE_ALLOWED_EMAIL_DOMAINS is required (e.g. student.ius.edu.ba)." })
    .transform((value) =>
      value
        .split(",")
        .map((domain) => domain.trim().toLowerCase())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(
          z.string().regex(DOMAIN_PATTERN, {
            error:
              "FENSPACE_ALLOWED_EMAIL_DOMAINS must list bare domains such as student.ius.edu.ba.",
          }),
        )
        .min(1, { error: "FENSPACE_ALLOWED_EMAIL_DOMAINS must list at least one domain." }),
    ),
  FENSPACE_APP_URL: z
    .string({ error: "FENSPACE_APP_URL is required (e.g. http://localhost:3000)." })
    .refine((value) => URL.canParse(value) && /^https?:$/.test(new URL(value).protocol), {
      error: "FENSPACE_APP_URL must be an absolute http(s) URL.",
    }),
});

/**
 * Validated, non-secret settings. Render code can read these (via `services().config`), so
 * secrets such as the database URL are deliberately not part of it; see `loadDatabaseUrl`.
 */
export interface AppConfig {
  env: DeploymentEnv;
  dataAdapter: DataAdapterName;
  authProvider: "mock";
  mailer: "mock";
  fileStorage: FileStorageName;
  /** Folder for uploaded files when `fileStorage` is "local"; null otherwise. */
  fileStorageDir: string | null;
  allowedEmailDomains: string[];
  /** Public origin without a trailing slash, used for links in emails. */
  appUrl: string;
  /** True whenever fictional data or development sign-in is active. The UI must say so. */
  usesMockData: boolean;
  /** True when the data itself is fictional (mock data adapter), not just the sign-in. */
  usesFictionalData: boolean;
  /** Session cookies are `Secure` when the app is served over HTTPS. */
  secureCookies: boolean;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

/**
 * Validates environment variables. There is deliberately no default data source: a
 * missing variable is an error, never a silent fallback to fictional data.
 */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const input = { ...env };
  if (!input.FENSPACE_ENV && env.NODE_ENV !== "production") {
    input.FENSPACE_ENV = "development";
  }

  const parsed = envSchema.safeParse(input);
  if (!parsed.success) {
    throw new ConfigError(`Invalid FENSpace configuration:\n${z.prettifyError(parsed.error)}`);
  }

  const values = parsed.data;
  const appUrl = new URL(values.FENSPACE_APP_URL);

  // Notes live in the data source and their files in file storage, so the two must
  // persist (or not) together: otherwise notes would outlive their files after a restart.
  const persistentData = values.FENSPACE_DATA_ADAPTER !== "mock";
  const persistentFiles = values.FENSPACE_FILE_STORAGE !== "mock";
  if (persistentData !== persistentFiles) {
    throw new ConfigError(
      'FENSPACE_DATA_ADAPTER=mysql needs FENSPACE_FILE_STORAGE=local, and "mock" data needs "mock" file storage.',
    );
  }
  if (values.FENSPACE_DATA_ADAPTER === "mysql") loadDatabaseUrl(env);
  const fileStorageDir =
    values.FENSPACE_FILE_STORAGE === "local" ? values.FENSPACE_FILE_STORAGE_DIR || null : null;
  if (values.FENSPACE_FILE_STORAGE === "local" && !fileStorageDir) {
    throw new ConfigError(
      "FENSPACE_FILE_STORAGE_DIR is required with FENSPACE_FILE_STORAGE=local (e.g. ./storage).",
    );
  }

  const adapters: string[] = [
    values.FENSPACE_DATA_ADAPTER,
    values.FENSPACE_AUTH_PROVIDER,
    values.FENSPACE_MAILER,
    values.FENSPACE_FILE_STORAGE,
  ];
  const usesMockData = adapters.includes("mock");

  if (values.FENSPACE_ENV === "production") {
    if (usesMockData) {
      throw new ConfigError(
        "Mock adapters (fictional data, development sign-in, dev mailbox) cannot run with FENSPACE_ENV=production.",
      );
    }
    if (appUrl.protocol !== "https:") {
      throw new ConfigError("FENSPACE_APP_URL must use https when FENSPACE_ENV=production.");
    }
  }

  return {
    env: values.FENSPACE_ENV,
    dataAdapter: values.FENSPACE_DATA_ADAPTER,
    authProvider: values.FENSPACE_AUTH_PROVIDER,
    mailer: values.FENSPACE_MAILER,
    fileStorage: values.FENSPACE_FILE_STORAGE,
    fileStorageDir,
    allowedEmailDomains: values.FENSPACE_ALLOWED_EMAIL_DOMAINS,
    appUrl: appUrl.origin,
    usesMockData,
    usesFictionalData: values.FENSPACE_DATA_ADAPTER === "mock",
    secureCookies: appUrl.protocol === "https:",
  };
}

/**
 * The MySQL connection URL (`mysql://user:password@host:3306/database`). It contains a
 * password, so it is validated here but never stored in {@link AppConfig}.
 */
export function loadDatabaseUrl(env: Record<string, string | undefined>): string {
  const value = env.FENSPACE_DATABASE_URL?.trim();
  if (!value) {
    throw new ConfigError(
      "FENSPACE_DATABASE_URL is required with FENSPACE_DATA_ADAPTER=mysql (mysql://user:password@localhost:3306/fenspace_dev).",
    );
  }
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || url.protocol !== "mysql:" || !/^\/[A-Za-z0-9_]{1,64}$/.test(url.pathname)) {
    throw new ConfigError(
      "FENSPACE_DATABASE_URL must look like mysql://user:password@localhost:3306/fenspace_dev.",
    );
  }
  if (url.username === "USER" || url.password === "PASSWORD") {
    throw new ConfigError(
      "Replace USER and PASSWORD in FENSPACE_DATABASE_URL (.env.local) with your MySQL login.",
    );
  }
  return value;
}
