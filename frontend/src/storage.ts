// Small values remembered while the tab stays open, such as the chosen sort order of a list
// (sessionStorage, JS9 29-34). Storage can be blocked, so reading and writing never throw.

export function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch (error) {
    return null;
  }
}

export function writeSession(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch (error) {
    // Not remembered; nothing else changes.
  }
}
