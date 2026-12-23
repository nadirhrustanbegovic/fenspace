import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

/*
 * MySQL integration tests (`npm run test:db`). They need a MySQL server and
 * FENSPACE_TEST_DATABASE_URL (from the environment or .env.local). That database is
 * dropped and recreated on every run, so its name must end in _test.
 */
const localEnvFile = fileURLToPath(new URL("./.env.local", import.meta.url));
const localEnv = existsSync(localEnvFile) ? parseEnv(readFileSync(localEnvFile, "utf8")) : {};
const testDatabaseUrl =
  process.env.FENSPACE_TEST_DATABASE_URL ?? localEnv.FENSPACE_TEST_DATABASE_URL ?? "";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/db/**/*.test.ts"],
    environment: "node",
    // One shared database: run files one after another.
    fileParallelism: false,
    hookTimeout: 120_000,
    testTimeout: 30_000,
    env: { FENSPACE_TEST_DATABASE_URL: testDatabaseUrl },
  },
});
