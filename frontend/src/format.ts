// Small text helpers for dates, file sizes and counts.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-23T10:15:00.000Z" -> "23 Dec 2026" (in the browser's time zone). */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) {
    return "";
  }
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** A calendar day: "2027-02-08" -> "8 Feb 2027", the same in every time zone. */
export function formatDay(day: string): string {
  const parts = day.split("-");
  const month = MONTHS[Number(parts[1]) - 1];
  return parts.length === 3 && month !== undefined
    ? `${Number(parts[2])} ${month} ${parts[0]}`
    : day;
}

/** "23 Dec 2026, 9:05" (in the browser's time zone), for the audit log. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) {
    return "";
  }
  const minutes = date.getMinutes();
  return `${formatDate(iso)}, ${date.getHours()}:${minutes < 10 ? "0" : ""}${minutes}`;
}

/** 2048 -> "2 KB", 1572864 -> "1.5 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
}

/** (1, "note") -> "1 note", (3, "note") -> "3 notes", (2, "reply", "replies") -> "2 replies". */
export function pluralize(count: number, word: string, plural: string = word + "s"): string {
  return `${count} ${count === 1 ? word : plural}`;
}
