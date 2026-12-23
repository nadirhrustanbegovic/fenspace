import Link from "next/link";
import { AnimalAvatar } from "@/components/brand/animal-avatar";
import type { AvatarAnimal } from "@/domain/avatars";
import { profileHref } from "@/domain/profiles";

/**
 * An author's avatar and name, linked to their profile when they have one (not for deleted
 * or suspended accounts). Don't use it inside another link.
 */
export function AuthorName({
  name,
  animal,
  profileId,
}: {
  name: string;
  animal: AvatarAnimal | null;
  profileId: string | null;
}) {
  return (
    <>
      {animal ? (
        <AnimalAvatar animal={animal} size="xs" className="mr-1.5 inline-flex align-middle" />
      ) : null}
      {profileId ? (
        <Link
          href={profileHref(profileId)}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {name}
        </Link>
      ) : (
        <span className="font-medium text-foreground">{name}</span>
      )}
    </>
  );
}
