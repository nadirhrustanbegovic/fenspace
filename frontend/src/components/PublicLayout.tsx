import type { ReactNode } from "react";
import PublicHeader from "./PublicHeader.tsx";
import SiteFooter from "./SiteFooter.tsx";

/** Frame of every public page: skip link, header, the page itself and the footer. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <PublicHeader />
      <main id="main-content">{children}</main>
      <SiteFooter />
    </>
  );
}
