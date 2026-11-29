/**
 * Lower-cases and strips diacritics for search, so "Đorđe Ćatić" matches "dorde catic".
 * "đ" has no Unicode decomposition, so it is mapped explicitly.
 */
export function foldForSearch(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/g, "d");
}

/** True if the text contains control characters (optionally allowing line breaks and tabs). */
export function hasControlCharacters(value: string, allowNewlines: boolean): boolean {
  return Array.from(value).some((character) => {
    const code = character.codePointAt(0) ?? 0;
    if (allowNewlines && (character === "\n" || character === "\r" || character === "\t")) {
      return false;
    }
    return code < 0x20 || code === 0x7f;
  });
}

/** First characters of a text, cut at a word boundary, for list previews. */
export function excerpt(value: string, maxLength = 180): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
