// Small text helpers for lists and search.

/** The text on one line, cut to at most `max` characters with "…". */
export function excerpt(text: string | null, max: number): string | null {
  if (text === null) {
    return null;
  }
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) {
    return flat;
  }
  return `${flat.slice(0, max - 1).trim()}…`;
}

// Letters with accents and their plain letter, so "hodzic" finds "Hodžić" (Bosnian first).
const PLAIN_LETTERS: [RegExp, string][] = [
  [/[čćçĉ]/g, "c"],
  [/[šś]/g, "s"],
  [/[žźż]/g, "z"],
  [/đ/g, "d"],
  [/[áàâäãå]/g, "a"],
  [/[éèêë]/g, "e"],
  [/[íìîï]/g, "i"],
  [/[óòôöõ]/g, "o"],
  [/[úùûü]/g, "u"],
  [/ñ/g, "n"],
];

/** Lower case without accents, for comparing what a student typed with titles and text. */
export function foldText(text: string): string {
  let folded = text.toLowerCase();
  PLAIN_LETTERS.forEach((pair) => {
    folded = folded.replace(pair[0], pair[1]);
  });
  return folded;
}
