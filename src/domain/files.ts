/**
 * Upload rules for notes. PDF only for the MVP; other formats need confirmed safe
 * handling first. The size limit is a proposal pending team confirmation.
 */
export const MAX_NOTE_FILE_BYTES = 20 * 1024 * 1024;
export const NOTE_FILE_CONTENT_TYPE = "application/pdf";
export const NOTE_FILE_ACCEPT = ".pdf,application/pdf";

/** PDF files start with "%PDF-" (the spec allows it anywhere in the first 1024 bytes). */
export function looksLikePdf(bytes: Uint8Array): boolean {
  const signature = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  const limit = Math.min(bytes.length - signature.length, 1024);
  for (let start = 0; start <= limit; start += 1) {
    if (signature.every((byte, index) => bytes[start + index] === byte)) return true;
  }
  return false;
}

/** Client-claimed type/extension check. Not trusted on its own; the content is checked too. */
export function claimsToBePdf(fileName: string, contentType: string): boolean {
  return contentType === NOTE_FILE_CONTENT_TYPE || fileName.toLowerCase().endsWith(".pdf");
}

/**
 * Display/download name derived from the uploaded name: no paths, control characters or
 * reserved characters, at most 100 characters, always ending in ".pdf". Storage keys are
 * generated separately and never derived from user input.
 */
export function sanitizeFileName(rawName: string, fallback = "notes"): string {
  const base = rawName.split(/[\\/]/).pop() ?? "";
  let name = Array.from(base)
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 0x20 && code !== 0x7f && !'<>:"|?*'.includes(character);
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  name = name.replace(/\.pdf$/i, "").trim() || fallback;
  return `${name.slice(0, 96)}.pdf`;
}

/** ASCII-only variant for the legacy `filename=` parameter of Content-Disposition. */
export function asciiFileName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^A-Za-z0-9._ -]/g, "_");
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
