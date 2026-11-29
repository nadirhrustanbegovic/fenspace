"use client";

import { usePathname } from "next/navigation";
import { getActiveSection } from "@/features/navigation/sections";
import { MobileNavLinks } from "./mobile-nav-links";

export function MobileNav() {
  const pathname = usePathname();
  return <MobileNavLinks active={getActiveSection(pathname)} pathname={pathname} />;
}
