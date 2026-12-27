import { useEffect, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../hooks/useAuth.ts";
import { rememberNextPath } from "../nextPath.ts";
import AppHeader, { type Section } from "./AppHeader.tsx";

/**
 * Frame of every signed-in page. Signed-out visitors are sent to the login page, and come
 * back here after signing in. This only decides what to show: the API checks the session
 * again for every piece of data, so hiding a page here is never the protection.
 */
export default function AppLayout({
  section,
  children,
}: {
  section: Section;
  children: ReactNode;
}) {
  const { status, viewer } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (status === "ready" && viewer === null) {
      const { pathname, search, hash } = window.location;
      rememberNextPath(pathname + search + hash);
      navigate("/login");
    }
  }, [status, viewer, navigate]);

  if (status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (viewer === null) {
    return null;
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <AppHeader viewer={viewer} section={section} />
      <main id="main-content" className="page-width app-main">
        {children}
      </main>
    </>
  );
}
