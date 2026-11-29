/**
 * Session cookie name. Shared by the proxy (optimistic presence check) and the server
 * session code. Kept free of server-only imports so the proxy can use it.
 */
export const SESSION_COOKIE_NAME = "fenspace_session";
