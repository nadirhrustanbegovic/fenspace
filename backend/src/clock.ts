// The current time, passed to the routes that depend on dates (which semester is running).
// Tests pass a fixed clock so their results don't change with the calendar.

export type Clock = () => Date;

export function systemClock(): Date {
  return new Date();
}

/** Today's date as "YYYY-MM-DD" (UTC). */
export function todayOf(clock: Clock): string {
  return clock().toISOString().slice(0, 10);
}
