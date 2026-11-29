import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Viewer } from "@/domain/identity";
import { SESSION_COOKIE_NAME } from "@/lib/session-cookie";
import { services } from "@/server/container";
import type { SessionHandle } from "@/server/ports";

/*
 * Data Access Layer for the current user. Reading the session is request-time work:
 * render anything that calls these helpers inside a <Suspense> boundary.
 */

export async function readSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE_NAME)?.value;
}

/** The signed-in user for this request, or null. Deduplicated within a render pass. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = await readSessionToken();
  if (!token) return null;
  const { auth } = await services();
  return auth.getViewer(token);
});

/**
 * Returns the signed-in user or redirects to the login page. Call it in every protected
 * page section, Server Action and Route Handler; the proxy's cookie check is only an
 * optimistic shortcut, not a security boundary.
 */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer) return viewer;
  const hadSession = Boolean(await readSessionToken());
  redirect(hadSession ? "/login?reason=expired" : "/login");
}

/** Server Actions / Route Handlers only. */
export async function setSessionCookie(session: SessionHandle): Promise<void> {
  const { config } = await services();
  (await cookies()).set(SESSION_COOKIE_NAME, session.token, {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: "lax",
    path: "/",
    expires: session.expiresAt,
  });
}

/** Server Actions / Route Handlers only. */
export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE_NAME);
}
