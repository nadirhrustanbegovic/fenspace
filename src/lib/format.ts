const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Sarajevo",
});

/** "4 Oct 2026", in Sarajevo time so server and client agree. */
export function formatDate(date: Date): string {
  return dateFormat.format(date);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Sarajevo",
});

/** "4 Oct 2026, 14:05", in Sarajevo time. */
export function formatDateTime(date: Date): string {
  return dateTimeFormat.format(date);
}
