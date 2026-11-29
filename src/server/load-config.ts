import * as z from "zod";

/*
 * Pure configuration parsing (no `server-only`, no Next.js imports) so it can be used by
 * instrumentation, unit tests and the server alike. Application code should call
 * `getConfig()` from `./config` instead.
 */

export const DEPLOYMENT_ENVS = ["development", "test", "staging", "production"] as const;
export type DeploymentEnv = (typeof DEPLOYMENT_ENVS)[number];

const DOMAIN_PATTERN = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/;

const envSchema = z.object({
  FENSPACE_ENV: z.enum(DEPLOYMENT_ENVS, {
    error: `FENSPACE_ENV must be one of: ${DEPLOYMENT_ENVS.join(", ")}.`,
  }),
  FENSPACE_DATA_ADAPTER: z.enum(["mock"], {
    error:
      'FENSPACE_DATA_ADAPTER is required. Until the existing database has been reviewed, the only adapter is "mock".',
  }),
  FENSPACE_AUTH_PROVIDER: z.enum(["mock"], {
    error: 'FENSPACE_AUTH_PROVIDER is required. The only provider so far is "mock".',
  }),
  FENSPACE_MAILER: z.enum(["mock"], {
    error: 'FENSPACE_MAILER is required. The only mailer so far is "mock".',
  }),
  FENSPACE_FILE_STORAGE: z.enum(["mock"], {
    error: 'FENSPACE_FILE_STORAGE is required. The only file storage so far is "mock" (in memory).',
  }),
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

export interface AppConfig {
  env: DeploymentEnv;
  dataAdapter: "mock";
  authProvider: "mock";
  mailer: "mock";
  fileStorage: "mock";
  allowedEmailDomains: string[];
  /** Public origin without a trailing slash, used for links in emails. */
  appUrl: string;
  /** True whenever fictional data or development sign-in is active. The UI must say so. */
  usesMockData: boolean;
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
    allowedEmailDomains: values.FENSPACE_ALLOWED_EMAIL_DOMAINS,
    appUrl: appUrl.origin,
    usesMockData,
    secureCookies: appUrl.protocol === "https:",
  };
}
