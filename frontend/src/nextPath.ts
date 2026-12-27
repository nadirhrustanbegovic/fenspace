// Remembers which page a signed-out student tried to open, so they come back to it after
// signing in. Kept in sessionStorage (JS9 29-34) instead of a ?next= query string.

const KEY = "fenspace-next";

export function rememberNextPath(path: string): void {
  try {
    sessionStorage.setItem(KEY, path);
  } catch (error) {
    // Storage can be blocked; the student then lands on Home after signing in.
  }
}

export function readNextPath(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch (error) {
    return null;
  }
}

export function forgetNextPath(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch (error) {
    // Nothing to forget.
  }
}
