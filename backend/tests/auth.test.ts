import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createClient,
  latestEmail,
  latestToken,
  registration,
  signedInClient,
  startTestServer,
  TEST_DOMAIN,
  uniqueEmail,
  type TestServer,
} from "./helpers.ts";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

afterAll(async () => {
  await server.close();
});

function studentRow(email: string) {
  return server.db.prepare("SELECT * FROM students WHERE email = ?").get(email) as
    Record<string, unknown> | undefined;
}

describe("registration", () => {
  it("explains every problem with the form", async () => {
    const client = createClient(server.baseUrl);
    const res = await client.post("/api/auth/register", {
      displayName: " ",
      email: "not-an-email",
      programId: "",
      yearOfStudy: "9",
      acceptGuidelines: false,
    });
    expect(res.status).toBe(400);
    expect(res.body.fields).toEqual({
      displayName: "Enter a display name.",
      email: "Enter a valid email address.",
      programId: "Choose your study program.",
      yearOfStudy: "Choose a year from the list.",
      acceptGuidelines: "Please accept the community guidelines to continue.",
    });
  });

  it("only accepts plain addresses on the student domain", async () => {
    const client = createClient(server.baseUrl);
    const other = await client.post("/api/auth/register", registration("lena@gmail.com"));
    expect(other.body.fields.email).toBe(`Use your IUS student email ending in @${TEST_DOMAIN}.`);
    const subdomain = await client.post(
      "/api/auth/register",
      registration(`lena@x.${TEST_DOMAIN}`),
    );
    expect(subdomain.body.fields.email).toBe(
      `Use your IUS student email ending in @${TEST_DOMAIN}.`,
    );
    const tagged = await client.post("/api/auth/register", registration(`lena+2@${TEST_DOMAIN}`));
    expect(tagged.body.fields.email).toBe('Use your plain student address, without a "+" tag.');
  });

  it("refuses a program that doesn't exist", async () => {
    const client = createClient(server.baseUrl);
    const form = registration(uniqueEmail());
    form.programId = "999";
    const res = await client.post("/api/auth/register", form);
    expect(res.status).toBe(400);
    expect(res.body.fields).toEqual({ programId: "Choose a program from the list." });
  });

  it("creates the account only when the emailed link is confirmed", async () => {
    const email = uniqueEmail("lena").toUpperCase();
    const normalized = email.toLowerCase();
    const client = createClient(server.baseUrl);
    const form = registration(`  ${email} `);
    form.displayName = "  Lena   Hodžić  Sample ";

    const res = await client.post("/api/auth/register", form);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "sent" });
    expect(studentRow(normalized)).toBeUndefined();

    const message = latestEmail(server.db, normalized);
    expect(message.subject).toBe("Confirm your FENSpace account");
    expect(message.text).toContain("Hi Lena Hodžić Sample,");
    expect(message.link).toMatch(/^http:\/\/localhost:5174\/verify\/[A-Za-z0-9_-]{43}$/);

    const token = latestToken(server.db, normalized);
    expect((await client.post("/api/auth/check-link", { token: token })).body).toEqual({
      valid: true,
    });

    const verified = await client.post("/api/auth/verify", { token: token });
    expect(verified.status).toBe(200);
    expect(verified.body).toEqual({ redirectTo: "/dashboard" });
    expect(verified.setCookie).toMatch(
      /^fenspace_session=[A-Za-z0-9_-]{43}; Path=\/api; HttpOnly; SameSite=Lax; Expires=/,
    );

    const row = studentRow(normalized);
    expect(row).toMatchObject({
      first_name: "Lena",
      last_name: "Hodžić Sample",
      username: normalized.split("@")[0],
      major_id: 2,
      year_of_study: 3,
      role: "student",
      status: "active",
      password_hash: null,
    });
    expect(row?.public_id).toMatch(/^[a-f0-9]{16}$/);

    const me = await client.get("/api/auth/me");
    expect(me.body.viewer).toEqual({
      publicId: row?.public_id,
      displayName: "Lena Hodžić Sample",
      email: normalized,
      programId: 2,
      programName: "Computer Engineering",
      yearOfStudy: 3,
      role: "student",
      roleLabel: "Student",
      canModerate: false,
      isAdmin: false,
    });
  });

  it("gives the same answer for an address that already has an account, and sends a sign-in link", async () => {
    const { email } = await signedInClient(server);
    const client = createClient(server.baseUrl);
    const res = await client.post("/api/auth/register", registration(email));
    expect(res.body).toEqual({ status: "sent" });
    expect(latestEmail(server.db, email).subject).toBe("Sign in to FENSpace");
    await client.post("/api/auth/verify", { token: latestToken(server.db, email) });
    expect(server.db.prepare("SELECT * FROM students WHERE email = ?").all(email)).toHaveLength(1);
  });
});

describe("sign-in links", () => {
  it("work once", async () => {
    const { email } = await signedInClient(server);
    const client = createClient(server.baseUrl);
    await client.post("/api/auth/login", { email: email });
    const token = latestToken(server.db, email);
    expect((await client.post("/api/auth/verify", { token: token })).status).toBe(200);

    const again = await client.post("/api/auth/verify", { token: token });
    expect(again.status).toBe(400);
    expect(again.body.reason).toBe("invalid_link");
    expect((await client.post("/api/auth/check-link", { token: token })).body).toEqual({
      valid: false,
    });
  });

  it("stop working when a newer link is sent", async () => {
    const { email } = await signedInClient(server);
    const client = createClient(server.baseUrl);
    await client.post("/api/auth/login", { email: email });
    const first = latestToken(server.db, email);
    await client.post("/api/auth/login", { email: email });
    const second = latestToken(server.db, email);
    expect((await client.post("/api/auth/verify", { token: first })).status).toBe(400);
    expect((await client.post("/api/auth/verify", { token: second })).status).toBe(200);
  });

  it("expire after 15 minutes", async () => {
    const { email } = await signedInClient(server);
    const client = createClient(server.baseUrl);
    await client.post("/api/auth/login", { email: email });
    server.db
      .prepare("UPDATE auth_links SET expires_at = ? WHERE email = ?")
      .run(new Date(Date.now() - 1000).toISOString(), email);
    const res = await client.post("/api/auth/verify", { token: latestToken(server.db, email) });
    expect(res.status).toBe(400);
  });

  it("are refused when malformed, without touching the database", async () => {
    const client = createClient(server.baseUrl);
    expect((await client.post("/api/auth/verify", { token: "short" })).status).toBe(400);
    expect((await client.post("/api/auth/verify", { token: 42 })).status).toBe(400);
    expect((await client.post("/api/auth/verify", {})).status).toBe(400);
  });

  it("tell an address without an account how to register, without a sign-in link", async () => {
    const email = uniqueEmail("nobody");
    const client = createClient(server.baseUrl);
    const res = await client.post("/api/auth/login", { email: email });
    expect(res.body).toEqual({ status: "sent" });
    const message = latestEmail(server.db, email);
    expect(message.subject).toBe("FENSpace sign-in request");
    expect(message.link).toBe("http://localhost:5174/register");
  });

  it("bring the student back to the page they wanted, but only on this site", async () => {
    const { email } = await signedInClient(server);
    const client = createClient(server.baseUrl);

    await client.post("/api/auth/login", { email: email, next: "/courses/12?tab=notes" });
    let res = await client.post("/api/auth/verify", { token: latestToken(server.db, email) });
    expect(res.body.redirectTo).toBe("/courses/12?tab=notes");

    await client.post("/api/auth/login", { email: email, next: "//evil.example/steal" });
    res = await client.post("/api/auth/verify", { token: latestToken(server.db, email) });
    expect(res.body.redirectTo).toBe("/dashboard");
  });

  it("are limited to 5 emails per address every 15 minutes", async () => {
    const { email } = await signedInClient(server);
    const client = createClient(server.baseUrl);
    // signedInClient already used one (the registration email).
    for (let i = 0; i < 4; i++) {
      expect((await client.post("/api/auth/login", { email: email })).status).toBe(200);
    }
    const limited = await client.post("/api/auth/login", { email: email });
    expect(limited.status).toBe(429);
    expect(limited.body.retryAfterSeconds).toBeGreaterThan(0);
    expect(limited.body.error).toMatch(/^Too many emails were requested for this address/);
  });
});

describe("sessions", () => {
  it("end with logout, and the cookie is cleared", async () => {
    const { client } = await signedInClient(server);
    const cookie = client.cookie();
    expect((await client.get("/api/auth/me")).body.viewer).not.toBeNull();

    const res = await client.post("/api/auth/logout");
    expect(res.body).toEqual({ status: "signed-out" });
    expect(res.setCookie).toBe("fenspace_session=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0");
    expect((await client.get("/api/auth/me")).body).toEqual({ viewer: null });

    // The old cookie no longer works either, even if someone kept a copy.
    const res2 = await fetch(`${server.baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie ?? "" },
    });
    expect(await res2.json()).toEqual({ viewer: null });
  });

  it("stop working when they expire", async () => {
    const { client, email } = await signedInClient(server);
    const id = (studentRow(email) as { student_id: number }).student_id;
    server.db
      .prepare("UPDATE sessions SET expires_at = ? WHERE student_id = ?")
      .run(new Date(Date.now() - 1000).toISOString(), id);
    expect((await client.get("/api/auth/me")).body).toEqual({ viewer: null });
  });

  it("stop working when the account is suspended, and no new links are sent", async () => {
    const { client, email } = await signedInClient(server);
    await client.post("/api/auth/login", { email: email });
    const pendingToken = latestToken(server.db, email);
    server.db.prepare("UPDATE students SET status = 'suspended' WHERE email = ?").run(email);

    expect((await client.get("/api/auth/me")).body).toEqual({ viewer: null });
    const res = await client.post("/api/auth/verify", { token: pendingToken });
    expect(res.status).toBe(403);
    expect(res.body.reason).toBe("account_unavailable");

    const before = latestEmail(server.db, email).id;
    await client.post("/api/auth/login", { email: email });
    expect(latestEmail(server.db, email).id).toBe(before);
  });

  it("show staff roles to the frontend", async () => {
    const client = createClient(server.baseUrl);
    const email = `demo.admin@${TEST_DOMAIN}`;
    await client.post("/api/auth/login", { email: email });
    await client.post("/api/auth/verify", { token: latestToken(server.db, email) });
    const viewer = (await client.get("/api/auth/me")).body.viewer;
    expect(viewer).toMatchObject({
      displayName: "Demo Admin",
      role: "admin",
      roleLabel: "Administrator",
      canModerate: true,
      isAdmin: true,
      yearOfStudy: null,
    });
  });
});

describe("dev mailbox", () => {
  it("lists sent emails, newest first", async () => {
    const email = uniqueEmail("mailbox");
    const client = createClient(server.baseUrl);
    await client.post("/api/auth/register", registration(email));
    const res = await client.get("/api/dev/mailbox");
    expect(res.status).toBe(200);
    const ids = res.body.messages.map((message: { id: number }) => message.id);
    expect(ids).toEqual(ids.slice().sort((a: number, b: number) => b - a));
    expect(res.body.messages.find((m: { to: string }) => m.to === email).subject).toBe(
      "Confirm your FENSpace account",
    );
  });
});
