import "server-only";
import { loadConfig, type AppConfig } from "./load-config";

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
