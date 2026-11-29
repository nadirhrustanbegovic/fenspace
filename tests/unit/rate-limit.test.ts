import { describe, expect, it } from "vitest";
import { createMemoryRateLimiter } from "@/server/rate-limit";

describe("memory rate limiter", () => {
  it("allows up to the limit per window and then reports when to retry", () => {
    let now = 0;
    const limiter = createMemoryRateLimiter({
      limit: 2,
      windowMs: 1000,
      clock: () => new Date(now),
    });

    expect(limiter.consume("a").allowed).toBe(true);
    expect(limiter.consume("a").allowed).toBe(true);
    now = 400;
    expect(limiter.consume("a")).toEqual({ allowed: false, retryAfterMs: 600 });
    expect(limiter.consume("b").allowed).toBe(true);

    now = 1000;
    expect(limiter.consume("a").allowed).toBe(true);
  });

  it("caps memory use by evicting old keys", () => {
    let now = 0;
    const limiter = createMemoryRateLimiter({
      limit: 1,
      windowMs: 1000,
      clock: () => new Date(now),
      maxKeys: 2,
    });
    limiter.consume("a");
    limiter.consume("b");
    now = 10;
    expect(limiter.consume("c").allowed).toBe(true);
    // "a" was evicted to make room, so it starts a fresh window.
    expect(limiter.consume("a").allowed).toBe(true);
  });
});
