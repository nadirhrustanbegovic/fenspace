// Animal avatars (D-39): every student gets one of 16 animals drawn for FENSpace, picked from
// their random profile ID, so it is the same on every page with nothing stored and no photo.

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
];

const HEX_DIGITS = "0123456789abcdef";

/**
 * The last character of a profile ID is a random hex digit (0 to 15): one animal for each.
 * Without a profile (a former student) the avatar is a plain circle.
 */
export function avatarFile(profileId: string | null): string {
  if (profileId === null) {
    return "none";
  }
  const index = HEX_DIGITS.indexOf(profileId.charAt(profileId.length - 1));
  return index === -1 ? AVATAR_ANIMALS[0] : AVATAR_ANIMALS[index];
}
