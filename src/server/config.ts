import "server-only";
import { loadConfig, loadDatabaseUrl, type AppConfig } from "./load-config";

export type { AppConfig } from "./load-config";

let cached: AppConfig | undefined;

/**
 * Validated configuration, read from the environment at request time. Never call this
 * during prerendering; go through `services()` (which defers to request time) instead.
 */
export function getConfig(): AppConfig {
  cached ??= loadConfig(process.env);
  return cached;
}

/** The MySQL connection URL. Secret: only the composition root may read it. */
export function getDatabaseUrl(): string {
  return loadDatabaseUrl(process.env);
}
