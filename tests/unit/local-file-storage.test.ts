import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocalFileStorage } from "@/server/adapters/local/file-storage";

describe("LocalFileStorage", () => {
  let root: string;
  let storage: LocalFileStorage;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "fenspace-storage-"));
    storage = new LocalFileStorage(root);
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("stores, reads and deletes files", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.4 test");
    await storage.put("notes/abc-123.pdf", { bytes, contentType: "application/pdf" });

    const stored = await storage.get("notes/abc-123.pdf");
    expect(stored?.contentType).toBe("application/pdf");
    expect(Array.from(stored?.bytes ?? [])).toEqual(Array.from(bytes));
    expect(await readdir(path.join(root, "notes"))).toEqual(["abc-123.pdf"]);

    await storage.delete("notes/abc-123.pdf");
    expect(await storage.get("notes/abc-123.pdf")).toBeNull();
    await storage.delete("notes/abc-123.pdf"); // deleting twice is fine
  });

  it("returns null for files that don't exist", async () => {
    expect(await storage.get("notes/missing.pdf")).toBeNull();
  });

  it.each([
    "../outside.pdf",
    "notes/../../outside.pdf",
    "/etc/passwd.pdf",
    "notes\\evil.pdf",
    "C:/evil.pdf",
    "notes/.hidden.pdf",
    "notes/no-extension",
    "",
  ])("refuses unsafe keys (%s)", async (key) => {
    const object = { bytes: new Uint8Array([1]), contentType: "application/pdf" };
    await expect(storage.put(key, object)).rejects.toThrow(/Invalid storage key/);
    await expect(storage.get(key)).rejects.toThrow(/Invalid storage key/);
    await expect(storage.delete(key)).rejects.toThrow(/Invalid storage key/);
  });
});
