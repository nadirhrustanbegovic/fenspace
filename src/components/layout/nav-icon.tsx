import { House, LibraryBig, Trophy, type LucideIcon } from "lucide-react";
import type { SectionId } from "@/features/navigation/sections";

const ICONS: Record<SectionId, LucideIcon> = {
  home: House,
  courses: LibraryBig,
  contributors: Trophy,
};

export function NavIcon({ id, className }: { id: SectionId; className?: string }) {
  const Icon = ICONS[id];
  return <Icon className={className} aria-hidden />;
}
