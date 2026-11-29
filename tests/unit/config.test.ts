import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "@/server/load-config";

const BASE = {
  FENSPACE_DATA_ADAPTER: "mock",
  FENSPACE_AUTH_PROVIDER: "mock",
  FENSPACE_MAILER: "mock",
  FENSPACE_FILE_STORAGE: "mock",
  FENSPACE_ALLOWED_EMAIL_DOMAINS: "student.ius.edu.ba",
  FENSPACE_APP_URL: "http://localhost:3000",
};

describe("loadConfig", () => {
  it("defaults to the development environment outside production builds", () => {
    const config = loadConfig({ ...BASE, NODE_ENV: "development" });
    expect(config.env).toBe("development");
    expect(config.usesMockData).toBe(true);
    expect(config.secureCookies).toBe(false);
  });

  it("requires an explicit FENSPACE_ENV when NODE_ENV=production", () => {
    expect(() => loadConfig({ ...BASE, NODE_ENV: "production" })).toThrow(ConfigError);
    expect(loadConfig({ ...BASE, NODE_ENV: "production", FENSPACE_ENV: "test" }).env).toBe("test");
  });

  it("refuses mock adapters in production", () => {
    expect(() =>
      loadConfig({
        ...BASE,
        NODE_ENV: "production",
        FENSPACE_ENV: "production",
        FENSPACE_APP_URL: "https://fenspace.example",
      }),
    ).toThrow(/cannot run with FENSPACE_ENV=production/);
  });

  it("never silently falls back to mock data", () => {
    expect(() => loadConfig({ ...BASE, FENSPACE_DATA_ADAPTER: undefined })).toThrow(
      /FENSPACE_DATA_ADAPTER is required/,
    );
    expect(() => loadConfig({ ...BASE, FENSPACE_DATA_ADAPTER: "postgres" })).toThrow(ConfigError);
  });

  it("parses, trims and lower-cases the allowed domains", () => {
    const config = loadConfig({
      ...BASE,
      FENSPACE_ALLOWED_EMAIL_DOMAINS: " Student.IUS.edu.ba , other.example ",
    });
    expect(config.allowedEmailDomains).toEqual(["student.ius.edu.ba", "other.example"]);
  });

  it.each(["", "@student.ius.edu.ba", "localhost", "student.ius.edu.ba/path"])(
    "rejects an invalid domain list (%s)",
    (domains) => {
      expect(() => loadConfig({ ...BASE, FENSPACE_ALLOWED_EMAIL_DOMAINS: domains })).toThrow(
        ConfigError,
      );
    },
  );

  it("reduces the app URL to its origin and marks https cookies secure", () => {
    const config = loadConfig({
      ...BASE,
      FENSPACE_ENV: "staging",
      FENSPACE_APP_URL: "https://staging.example/some/path",
    });
    expect(config.appUrl).toBe("https://staging.example");
    expect(config.secureCookies).toBe(true);
  });

  it("rejects non-http app URLs", () => {
    expect(() => loadConfig({ ...BASE, FENSPACE_APP_URL: "ftp://example.com" })).toThrow(
      ConfigError,
    );
    expect(() => loadConfig({ ...BASE, FENSPACE_APP_URL: "not a url" })).toThrow(ConfigError);
  });
});
