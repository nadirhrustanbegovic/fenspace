import { NextResponse, type NextRequest } from "next/server";
import { isDevToolsPath, isProtectedPath } from "@/lib/routes";
import { SESSION_COOKIE_NAME } from "@/lib/session-cookie";

/**
 * Optimistic checks only (no database access):
 * - protected pages without a session cookie redirect to the login page;
 * - development tools are hidden unless mock auth runs outside production.
 * The real authorization happens on the server, in the DAL, for every request.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isDevToolsPath(pathname) && !devToolsEnabled()) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (isProtectedPath(pathname) && !request.cookies.has(SESSION_COOKIE_NAME)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

function devToolsEnabled(): boolean {
  return process.env.FENSPACE_AUTH_PROVIDER === "mock" && process.env.FENSPACE_ENV !== "production";
}

export const config = {
  // API routes are excluded: they authenticate every request themselves, and the proxy
  // would buffer (and cut off) upload bodies larger than 10 MB.
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|robots.txt).*)",
  ],
};
