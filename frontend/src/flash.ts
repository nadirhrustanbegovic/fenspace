// A message for the next page, such as "Thanks! Your notes are now available" after an
// upload. Kept in sessionStorage (JS9 29-34) because the page changes in between.

const KEY = "fenspace-flash";

export function setFlash(message: string): void {
  try {
    sessionStorage.setItem(KEY, message);
  } catch (error) {
    // Storage can be blocked; the message is then skipped.
  }
}

/** Reads the message without removing it (call clearFlash() once it is shown). */
export function readFlash(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch (error) {
    return null;
  }
}

export function clearFlash(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch (error) {
    // Nothing to clear.
  }
}
