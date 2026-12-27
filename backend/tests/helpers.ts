import fs from "node:fs";
import type { Server } from "node:http";
import os from "node:os";
import path from "node:path";
import { createApp } from "../src/app.ts";
import type { Config } from "../src/config.ts";
import { openDatabase, type Db } from "../src/database.ts";
import { seedDemoData } from "../src/demo-seed.ts";
import { listMailbox } from "../src/emails.ts";

export const TEST_DOMAIN = "student.example.edu";
export const APP_URL = "http://localhost:5174";

/** "Today" for every test: during the demo's current (Fall) semester. */
export const TEST_NOW = new Date("2026-11-10T10:00:00.000Z");

export const TEST_CONFIG: Config = {
  environment: "test",
  port: 0,
  databaseFile: ":memory:",
  uploadsDir: "",
  allowedEmailDomains: [TEST_DOMAIN],
  appUrl: APP_URL,
  devTools: true,
  seed: "demo",
};

export type TestServer = {
  baseUrl: string;
  db: Db;
  config: Config;
  close: () => Promise<void>;
};

/**
 * Starts the API on a free port with a fresh in-memory database, the fictional demo data, an
 * empty uploads folder and a clock fixed at TEST_NOW (unless the test passes its own).
 */
export async function startTestServer(clock: () => Date = () => TEST_NOW): Promise<TestServer> {
  const db = openDatabase(":memory:");
  seedDemoData(db, TEST_DOMAIN, TEST_NOW);
  const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), "fenspace-test-"));
  const config: Config = {
    environment: TEST_CONFIG.environment,
    port: TEST_CONFIG.port,
    databaseFile: TEST_CONFIG.databaseFile,
    uploadsDir: uploadsDir,
    allowedEmailDomains: TEST_CONFIG.allowedEmailDomains,
    appUrl: TEST_CONFIG.appUrl,
    devTools: TEST_CONFIG.devTools,
    seed: TEST_CONFIG.seed,
  };
  const app = createApp(config, db, clock);
  const server: Server = await new Promise((resolve) => {
    const started = app.listen(0, () => resolve(started));
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    db: db,
    config: config,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          fs.rmSync(uploadsDir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
}

export type Reply = { status: number; body: any; setCookie: string | null };

/** A tiny browser stand-in: remembers the session cookie between requests. */
export function createClient(baseUrl: string, origin: string | null = APP_URL) {
  let cookie: string | null = null;

  async function request(
    method: string,
    url: string,
    contentType: string | null,
    body: string | Uint8Array<ArrayBuffer> | undefined,
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (contentType !== null) headers["Content-Type"] = contentType;
    if (origin !== null) headers.Origin = origin;
    if (cookie !== null) headers.Cookie = cookie;
    const res = await fetch(baseUrl + url, { method: method, headers: headers, body: body });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie !== null) {
      const pair = setCookie.split(";")[0];
      cookie = pair.endsWith("=") ? null : pair;
    }
    return res;
  }

  async function send(method: string, url: string, body?: unknown): Promise<Reply> {
    const res = await request(
      method,
      url,
      "application/json",
      body === undefined ? undefined : JSON.stringify(body),
    );
    return { status: res.status, body: await res.json(), setCookie: res.headers.get("set-cookie") };
  }

  /** Sends bytes as the request body, as the upload form does. */
  async function upload(url: string, bytes: Buffer, contentType = "application/pdf") {
    const res = await request("POST", url, contentType, new Uint8Array(bytes));
    return { status: res.status, body: await res.json() };
  }

  /** A response that isn't JSON, such as a PDF. */
  async function download(url: string) {
    const res = await request("GET", url, null, undefined);
    return {
      status: res.status,
      headers: res.headers,
      bytes: Buffer.from(await res.arrayBuffer()),
    };
  }

  return {
    get: (url: string) => send("GET", url),
    post: (url: string, body: unknown = {}) => send("POST", url, body),
    put: (url: string, body: unknown = {}) => send("PUT", url, body),
    patch: (url: string, body: unknown = {}) => send("PATCH", url, body),
    delete: (url: string) => send("DELETE", url),
    upload: upload,
    download: download,
    cookie: () => cookie,
  };
}

let counter = 0;
/** A fresh, unused student address for each test. */
export function uniqueEmail(prefix = "student"): string {
  counter++;
  return `${prefix}.${Date.now().toString(36)}${counter}@${TEST_DOMAIN}`;
}

/** The newest email sent to an address. */
export function latestEmail(db: Db, to: string) {
  const message = listMailbox(db).find((m) => m.to === to);
  if (!message) throw new Error(`No email to ${to}`);
  return message;
}

/** The token from the newest sign-in or registration link sent to an address. */
export function latestToken(db: Db, to: string): string {
  const link = latestEmail(db, to).link ?? "";
  const token = link.split("/verify/")[1];
  if (!token) throw new Error(`The newest email to ${to} has no sign-in link`);
  return token;
}

/** A valid registration form for the address (fictional student). */
export function registration(email: string) {
  return {
    displayName: "Lena Sample",
    email: email,
    programId: "2",
    yearOfStudy: "3",
    acceptGuidelines: true,
  };
}

/** Signs in with an existing account (for example a demo account) through its emailed link. */
export async function signInAs(server: TestServer, email: string) {
  const client = createClient(server.baseUrl);
  await client.post("/api/auth/login", { email: email });
  await client.post("/api/auth/verify", { token: latestToken(server.db, email) });
  return client;
}

/** A small but valid PDF file. */
export function samplePdf(text = "Sample notes"): Buffer {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n% ${text}\n%%EOF\n`,
    "latin1",
  );
}

/** Registers and confirms a new account; returns a client that is signed in as it. */
export async function signedInClient(server: TestServer, email = uniqueEmail()) {
  const client = createClient(server.baseUrl);
  await client.post("/api/auth/register", registration(email));
  await client.post("/api/auth/verify", { token: latestToken(server.db, email) });
  return { client: client, email: email };
}

/** Registers a student with this display name; returns a client signed in as them. */
export async function signedInStudent(server: TestServer, displayName: string) {
  const email = uniqueEmail();
  const client = createClient(server.baseUrl);
  await client.post("/api/auth/register", {
    displayName: displayName,
    email: email,
    programId: "2",
    yearOfStudy: "3",
    acceptGuidelines: true,
  });
  await client.post("/api/auth/verify", { token: latestToken(server.db, email) });
  const me = await client.get("/api/auth/me");
  return { client: client, email: email, profileId: me.body.viewer.publicId as string };
}

/** Uploads a PDF and shares it as a note in CSX101's current semester; returns its ID. */
export async function shareNoteAs(
  client: ReturnType<typeof createClient>,
  title: string,
  description = "",
  week = 3,
  offeringId = 1,
): Promise<number> {
  const upload = await client.upload("/api/uploads?name=notes.pdf", samplePdf(title));
  const created = await client.post("/api/notes", {
    offeringId: offeringId,
    weekNumber: week,
    title: title,
    description: description,
    confirmRights: true,
    uploadId: upload.body.upload.id,
  });
  if (created.status !== 201) {
    throw new Error(`Sharing the note failed: ${JSON.stringify(created.body)}`);
  }
  return created.body.noteId as number;
}
