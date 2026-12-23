import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig, loadDatabaseUrl } from "@/server/load-config";

const MYSQL = {
  FENSPACE_DATA_ADAPTER: "mysql",
  FENSPACE_AUTH_PROVIDER: "mock",
  FENSPACE_MAILER: "mock",
  FENSPACE_FILE_STORAGE: "local",
  FENSPACE_FILE_STORAGE_DIR: "./storage",
  FENSPACE_DATABASE_URL: "mysql://fenspace:s3cr%40t@localhost:3306/fenspace_dev",
  FENSPACE_ALLOWED_EMAIL_DOMAINS: "student.ius.edu.ba",
  FENSPACE_APP_URL: "http://localhost:3000",
};

describe("MySQL configuration", () => {
  it("accepts the database with local file storage", () => {
    const config = loadConfig(MYSQL);
    expect(config.dataAdapter).toBe("mysql");
    expect(config.fileStorage).toBe("local");
    expect(config.fileStorageDir).toBe("./storage");
    expect(config.usesFictionalData).toBe(false);
    // Sign-in and email are still development mocks, so the UI keeps its notice.
    expect(config.usesMockData).toBe(true);
  });

  it("never puts the database password into the app configuration", () => {
    const config = loadConfig(MYSQL);
    expect(JSON.stringify(config)).not.toContain("s3cr");
    expect(loadDatabaseUrl(MYSQL)).toBe(MYSQL.FENSPACE_DATABASE_URL);
  });

  it("requires a mysql:// URL with a database name", () => {
    expect(() => loadConfig({ ...MYSQL, FENSPACE_DATABASE_URL: undefined })).toThrow(
      /FENSPACE_DATABASE_URL is required/,
    );
    for (const url of [
      "postgres://u:p@localhost/db",
      "mysql://u:p@localhost:3306",
      "mysql://u:p@localhost/bad-name",
      "not a url",
    ]) {
      expect(() => loadConfig({ ...MYSQL, FENSPACE_DATABASE_URL: url })).toThrow(ConfigError);
    }
  });

  it("explains that the .env.local placeholders must be replaced", () => {
    expect(() =>
      loadConfig({
        ...MYSQL,
        FENSPACE_DATABASE_URL: "mysql://USER:PASSWORD@localhost:3306/fenspace_dev",
      }),
    ).toThrow(/Replace USER and PASSWORD/);
  });

  it("keeps notes and their files together: mysql needs local storage, mock needs mock", () => {
    expect(() => loadConfig({ ...MYSQL, FENSPACE_FILE_STORAGE: "mock" })).toThrow(
      /needs FENSPACE_FILE_STORAGE=local/,
    );
    expect(() =>
      loadConfig({ ...MYSQL, FENSPACE_DATA_ADAPTER: "mock", FENSPACE_FILE_STORAGE: "local" }),
    ).toThrow(ConfigError);
  });

  it("requires a folder for local file storage", () => {
    expect(() => loadConfig({ ...MYSQL, FENSPACE_FILE_STORAGE_DIR: "" })).toThrow(
      /FENSPACE_FILE_STORAGE_DIR is required/,
    );
  });

  it("ignores database settings in mock mode", () => {
    const config = loadConfig({
      ...MYSQL,
      FENSPACE_DATA_ADAPTER: "mock",
      FENSPACE_FILE_STORAGE: "mock",
      FENSPACE_DATABASE_URL: "mysql://USER:PASSWORD@localhost:3306/fenspace_dev",
    });
    expect(config.dataAdapter).toBe("mock");
    expect(config.fileStorageDir).toBeNull();
    expect(config.usesFictionalData).toBe(true);
  });

  it("still refuses development sign-in in production", () => {
    expect(() =>
      loadConfig({
        ...MYSQL,
        NODE_ENV: "production",
        FENSPACE_ENV: "production",
        FENSPACE_APP_URL: "https://fenspace.example",
      }),
    ).toThrow(/cannot run with FENSPACE_ENV=production/);
  });
});
