"use client";

import { usePathname } from "next/navigation";
import { getActiveSection } from "@/features/navigation/sections";
import { MainNavLinks } from "./main-nav-links";

export function MainNav() {
  const pathname = usePathname();
  return <MainNavLinks active={getActiveSection(pathname)} pathname={pathname} />;
}
