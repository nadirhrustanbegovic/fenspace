import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

/**
 * End-to-end tests run against a production build in mock mode. Every test uses
 * unique fictional addresses, so tests can run in parallel against one server.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /.*\.mobile\.spec\.ts/,
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      testMatch: /.*\.mobile\.spec\.ts/,
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      FENSPACE_ENV: "test",
      FENSPACE_DATA_ADAPTER: "mock",
      FENSPACE_AUTH_PROVIDER: "mock",
      FENSPACE_MAILER: "mock",
      FENSPACE_FILE_STORAGE: "mock",
      FENSPACE_ALLOWED_EMAIL_DOMAINS: "student.ius.edu.ba",
      FENSPACE_APP_URL: baseURL,
    },
  },
});
