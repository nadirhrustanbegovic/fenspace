import { House, LibraryBig, MessagesSquare, NotebookText, type LucideIcon } from "lucide-react";
import type { SectionId } from "@/features/navigation/sections";

const ICONS: Record<SectionId, LucideIcon> = {
  home: House,
  notes: NotebookText,
  qa: MessagesSquare,
  courses: LibraryBig,
};

export function NavIcon({ id, className }: { id: SectionId; className?: string }) {
  const Icon = ICONS[id];
  return <Icon className={className} aria-hidden />;
}
