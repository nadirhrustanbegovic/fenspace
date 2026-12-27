// Who is signed in, for every page (R2 31-34). The session itself is an HttpOnly cookie the
// page can't read; this context asks the API (GET /api/auth/me) instead. The API checks the
// session again on every request, so this is only for showing the right things.

import { createContext, useEffect, useState, type ReactNode } from "react";
import { getJson, postJson } from "../api.ts";
import type { Viewer } from "../types.ts";

type AuthContextValue = {
  status: "loading" | "ready";
  viewer: Viewer | null;
  /** A one-time message for the login page, such as "You've been logged out." */
  notice: string | null;
  setNotice: (notice: string | null) => void;
  /** Asks the API again who is signed in (after signing in). */
  refresh: () => Promise<void>;
  /** Ends the session. Returns false if the API couldn't be reached. */
  signOut: () => Promise<boolean>;
};

export const AuthContext = createContext<AuthContextValue>({
  status: "loading",
  viewer: null,
  notice: null,
  setNotice: () => {},
  refresh: async () => {},
  signOut: async () => false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    const result = await getJson<{ viewer: Viewer | null }>("/api/auth/me");
    setViewer(result.ok ? result.data.viewer : null);
    setStatus("ready");
  }

  async function signOut() {
    const result = await postJson<{ status: string }>("/api/auth/logout", {});
    if (!result.ok) {
      return false;
    }
    setViewer(null);
    setNotice("You've been logged out.");
    return true;
  }

  useEffect(() => {
    refresh();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status: status,
        viewer: viewer,
        notice: notice,
        setNotice: setNotice,
        refresh: refresh,
        signOut: signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
