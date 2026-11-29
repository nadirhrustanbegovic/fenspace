/**
 * Runs once when a server instance starts. Validating configuration here makes a
 * misconfigured deployment (for example mock adapters with FENSPACE_ENV=production)
 * fail at startup instead of on the first request. Skipped during `next build`, which
 * does not need runtime configuration.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { loadConfig } = await import("./server/load-config");
  loadConfig(process.env);
}
