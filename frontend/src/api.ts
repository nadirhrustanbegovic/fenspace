// Talks to the backend. Reading uses fetch() as in R3 18-22; sending data uses fetch() with
// method, headers and a JSON.stringify() body (D-44), or a file as the body (D-48). None of
// these functions throws: a failed request comes back as { ok: false } with a message to show.

import type { FieldErrors } from "./types.ts";

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      status: number;
      error: string;
      fields: FieldErrors;
      retryAfterSeconds: number | null;
    };

const NETWORK_ERROR = "Couldn't reach FENSpace. Check your connection and try again.";
const SERVER_ERROR = "Something went wrong. Please try again.";

async function send<T>(url: string, options: RequestInit): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, options);
  } catch (error) {
    return { ok: false, status: 0, error: NETWORK_ERROR, fields: {}, retryAfterSeconds: null };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch (error) {
    // Not JSON, for example when the API isn't running and the proxy answers instead.
    body = null;
  }

  if (res.ok) {
    return { ok: true, status: res.status, data: body as T };
  }
  const details = (typeof body === "object" && body !== null ? body : {}) as {
    error?: unknown;
    fields?: unknown;
    retryAfterSeconds?: unknown;
  };
  return {
    ok: false,
    status: res.status,
    error:
      typeof details.error === "string"
        ? details.error
        : res.status === 0
          ? NETWORK_ERROR
          : SERVER_ERROR,
    fields:
      typeof details.fields === "object" && details.fields !== null
        ? (details.fields as FieldErrors)
        : {},
    retryAfterSeconds:
      typeof details.retryAfterSeconds === "number" ? details.retryAfterSeconds : null,
  };
}

export function getJson<T>(url: string): Promise<ApiResult<T>> {
  return send<T>(url, { method: "GET" });
}

/** POST, PUT, PATCH or DELETE with a JSON body. */
export function sendJson<T>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> {
  return send<T>(url, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function postJson<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  return sendJson<T>("POST", url, body);
}

/** Sends a PDF file as the request body (D-48). */
export function uploadPdf<T>(url: string, file: File): Promise<ApiResult<T>> {
  return send<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/pdf" },
    body: file,
  });
}
