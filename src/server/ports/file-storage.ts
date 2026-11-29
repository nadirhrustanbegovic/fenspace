export interface StoredObject {
  bytes: Uint8Array;
  contentType: string;
}

/**
 * Private file storage (S3-compatible or existing university storage in production).
 * Files are never publicly addressable: they are served only through an authorized route.
 */
export interface FileStorage {
  readonly kind: "mock";
  put(key: string, object: StoredObject): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
}
