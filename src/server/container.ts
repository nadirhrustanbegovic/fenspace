import "server-only";
import { io } from "next/cache";
import { createServices, type Services } from "./compose";
import { getConfig } from "./config";

export type { Services } from "./compose";

let instance: Services | undefined;

/**
 * The single entry point for server-side data access.
 *
 * Always `await services()`: with Cache Components, `io()` stops prerendering here, so
 * configuration and data are read at request time and never baked into a static shell
 * (this keeps the in-memory mock behaving like real database I/O). In Server Actions
 * and Route Handlers it resolves immediately.
 */
export async function services(): Promise<Services> {
  await io();
  instance ??= createServices(getConfig());
  return instance;
}
