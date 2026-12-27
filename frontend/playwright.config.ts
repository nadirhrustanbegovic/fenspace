import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// End-to-end tests (development-only tool, D-45). They start their own backend with an
// in-memory database (fictional demo data only) and their own Vite server, on ports that don't
// clash with `npm run dev`. Uploaded test PDFs go to a folder in the system's temp directory.
const API_PORT = 3101;
const WEB_PORT = 5174;
const baseURL = `http://localhost:${WEB_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    // Signs in the demo moderator once, so parallel tests don't race for sign-in links.
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    { name: "desktop-chromium", use: devices["Desktop Chrome"], dependencies: ["setup"] },
    { name: "mobile-chromium", use: devices["Pixel 7"], dependencies: ["setup"] },
  ],
  webServer: [
    {
      command: "npm start",
      cwd: "../backend",
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      env: {
        FENSPACE_ENV: "test",
        PORT: String(API_PORT),
        FENSPACE_DB_FILE: ":memory:",
        FENSPACE_SEED: "demo",
        FENSPACE_ALLOWED_EMAIL_DOMAINS: "student.ius.edu.ba",
        FENSPACE_APP_URL: baseURL,
        FENSPACE_UPLOADS_DIR: path.join(os.tmpdir(), "fenspace-e2e-uploads"),
      },
    },
    {
      command: `npx vite --port ${WEB_PORT}`,
      url: baseURL,
      reuseExistingServer: false,
      env: { FENSPACE_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
});
