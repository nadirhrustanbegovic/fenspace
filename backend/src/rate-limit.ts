// Limits how often something can happen per key, for example 5 sign-in emails per address
// every 15 minutes. Counts are kept in memory, which is enough for one server process.

type Window = { count: number; resetAt: number };

export type RateLimiter = {
  /** Counts one attempt. When the limit is reached, says how long to wait. */
  consume: (key: string) => { allowed: boolean; retryAfterSeconds: number };
};

const MAX_KEYS = 10000;

export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  let windows: Record<string, Window> = {};
  let keyCount = 0;

  // Keeps memory bounded: forgets windows that have already ended.
  function forgetEnded(now: number) {
    const kept: Record<string, Window> = {};
    let keptCount = 0;
    for (const key in windows) {
      if (windows[key].resetAt > now) {
        kept[key] = windows[key];
        keptCount++;
      }
    }
    windows = kept;
    keyCount = keptCount;
  }

  function consume(key: string) {
    const now = Date.now();
    let window = windows[key];
    if (window === undefined || window.resetAt <= now) {
      if (window === undefined) {
        if (keyCount >= MAX_KEYS) {
          forgetEnded(now);
        }
        keyCount++;
      }
      window = { count: 0, resetAt: now + windowMs };
      windows[key] = window;
    }
    if (window.count >= limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((window.resetAt - now) / 1000)),
      };
    }
    window.count++;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { consume: consume };
}

/** "You've posted a lot recently. Try again in 12 minutes." */
export function tooOftenMessage(retryAfterSeconds: number, what: string): string {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return `You've ${what} a lot recently. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}
