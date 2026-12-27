// The session cookie (D-47). It is HttpOnly, so page scripts can't read it, and
// SameSite=Lax, so other sites can't send it with their own form posts. It is only sent to
// /api, the only place that needs it. Set with res.setHeader("Set-Cookie", ...) (BE 29).

export const SESSION_COOKIE = "fenspace_session";

/** Finds one cookie in the Cookie request header: "a=1; fenspace_session=abc; b=2". */
export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) {
    return null;
  }
  const parts = header.split(";");
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    const equals = part.indexOf("=");
    if (equals > 0 && part.slice(0, equals) === name) {
      return part.slice(equals + 1);
    }
  }
  return null;
}

function attributes(secure: boolean): string {
  return `Path=/api; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export function sessionCookie(token: string, expiresAt: Date, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; ${attributes(secure)}; Expires=${expiresAt.toUTCString()}`;
}

/** Tells the browser to delete the session cookie. */
export function clearedSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; ${attributes(secure)}; Max-Age=0`;
}
