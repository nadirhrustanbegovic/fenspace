import { Skeleton } from "@/components/ui/skeleton";
import { avatarAnimalFor } from "@/domain/avatars";
import { ROLE_LABELS } from "@/domain/identity";
import { can } from "@/domain/permissions";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import { UserMenu } from "./user-menu";

/**
 * Resolves the session for the header. Because every protected layout renders it, it
 * also acts as the full-page-load guard: an invalid or expired session redirects to
 * the login page. Data access still re-checks the session on its own.
 */
export async function UserMenuSlot() {
  const viewer = await requireViewer();
  const { moderation } = await services();
  const openReports = await moderation.countOpenReports(viewer);
  return (
    <UserMenu
      displayName={viewer.displayName}
      email={viewer.email}
      roleLabel={ROLE_LABELS[viewer.role]}
      animal={avatarAnimalFor(viewer.id)}
      showAdmin={can(viewer.role, "moderation:review")}
      openReports={openReports}
    />
  );
}

export function UserMenuFallback() {
  return (
    <div className="flex items-center gap-2" aria-hidden="true">
      <Skeleton className="size-8 rounded-full" />
      <Skeleton className="hidden h-4 w-24 sm:block" />
    </div>
  );
}
