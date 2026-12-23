import type { UserId } from "./identity";

/**
 * Animal avatars (D-39). Every student gets one animal, derived from their user ID: the
 * same on every page and device, with nothing stored and no personal data involved.
 */
export const AVATAR_ANIMALS = [
  "fox",
  "owl",
  "turtle",
  "rabbit",
  "fish",
  "cat",
  "bear",
  "penguin",
  "whale",
  "deer",
  "hedgehog",
  "bee",
  "bird",
  "snail",
  "panda",
  "frog",
] as const;
export type AvatarAnimal = (typeof AVATAR_ANIMALS)[number];

/** 32-bit FNV-1a: small, fast and stable across runtimes. */
function hash(value: string): number {
  let result = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 0x01000193);
  }
  return result >>> 0;
}

export function avatarAnimalFor(userId: UserId): AvatarAnimal {
  return AVATAR_ANIMALS[hash(userId) % AVATAR_ANIMALS.length] ?? "fox";
}
