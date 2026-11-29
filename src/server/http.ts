import "server-only";

/**
 * CSRF protection for Route Handlers that change data (Server Actions get this from
 * Next.js automatically). Browsers always send `Origin` on cross-site POSTs, so the
 * request must come from a page on this same host.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
