/** One limiter check (BRIEF-101 P-5): over the limit carries the seconds left in the window (≥ 1). */
export type IRateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };
