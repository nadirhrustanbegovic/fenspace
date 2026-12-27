import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, startTestServer, TEST_DOMAIN, type TestServer } from "./helpers.ts";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

afterAll(async () => {
  await server.close();
});

describe("API", () => {
  it("reports that it and the database are running", async () => {
    const res = await fetch(`${server.baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", database: "ok" });
  });

  it("shares the allowed email domains and whether development tools are on", async () => {
    const res = await fetch(`${server.baseUrl}/api/public-config`);
    expect(await res.json()).toEqual({ allowedEmailDomains: [TEST_DOMAIN], devTools: true });
  });

  it("lists the study programs grouped by faculty, sorted by name", async () => {
    const res = await fetch(`${server.baseUrl}/api/programs`);
    const body = await res.json();
    expect(body.groups.map((group: { facultyName: string }) => group.facultyName)).toEqual([
      "Faculty of Business (sample)",
      "Faculty of Engineering and Natural Sciences",
      "Faculty of Social Sciences (sample)",
    ]);
    expect(body.groups[1].programs[0]).toEqual({ id: 1, name: "Architecture" });
  });

  it("answers unknown routes with a JSON 404", async () => {
    const res = await fetch(`${server.baseUrl}/api/does-not-exist`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found." });
  });

  it("rejects a body that isn't JSON with a 400, not a 500", async () => {
    const res = await fetch(`${server.baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not json",
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "The request body must be valid JSON." });
  });

  it("refuses changes that a browser says come from another site", async () => {
    const evil = createClient(server.baseUrl, "http://evil.example");
    const res = await evil.post("/api/auth/login", { email: `someone@${TEST_DOMAIN}` });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Requests from other sites are not allowed." });

    // Reading is still fine, and tools without an Origin header (cURL) are allowed.
    expect((await evil.get("/api/health")).status).toBe(200);
    const curl = createClient(server.baseUrl, null);
    expect((await curl.post("/api/auth/check-link", { token: "x" })).status).toBe(200);
  });
});
