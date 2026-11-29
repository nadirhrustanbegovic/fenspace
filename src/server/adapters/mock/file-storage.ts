import "server-only";
import type { FileStorage, StoredObject } from "@/server/ports";
import type { MockStore } from "./store";

/** DEVELOPMENT ONLY. Files live in memory and disappear when the server restarts. */
export class MockFileStorage implements FileStorage {
  readonly kind = "mock" as const;

  constructor(private readonly store: MockStore) {}

  async put(key: string, object: StoredObject): Promise<void> {
    this.store.files.set(key, { bytes: object.bytes.slice(), contentType: object.contentType });
  }

  async get(key: string): Promise<StoredObject | null> {
    const object = this.store.files.get(key);
    return object ? { bytes: object.bytes.slice(), contentType: object.contentType } : null;
  }

  async delete(key: string): Promise<void> {
    this.store.files.delete(key);
  }
}
