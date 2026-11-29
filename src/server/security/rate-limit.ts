/**
 * Fixed-window rate limiter. In-memory per server instance – sufficient to blunt
 * brute-force attempts; swap the store for Redis/Upstash when running many instances.
 */

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  check(key: string): RateLimitResult {
    const time = this.now();
    const record = this.hits.get(key);
    if (!record || record.resetAt <= time) {
      this.hits.set(key, { count: 1, resetAt: time + this.windowMs });
      this.prune(time);
      return { allowed: true, retryAfterSeconds: 0 };
    }
    record.count++;
    if (record.count > this.limit) {
      return { allowed: false, retryAfterSeconds: Math.ceil((record.resetAt - time) / 1000) };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  /** Bounded memory: drop expired windows once the map grows. */
  private prune(time: number) {
    if (this.hits.size < 10_000) return;
    for (const [key, record] of this.hits) if (record.resetAt <= time) this.hits.delete(key);
  }
}

export const loginLimiter = new RateLimiter(5, 15 * 60 * 1000);
export const registerLimiter = new RateLimiter(5, 60 * 60 * 1000);
export const uploadLimiter = new RateLimiter(10, 60 * 60 * 1000);
export const publicVerifyLimiter = new RateLimiter(30, 60 * 1000);
export const lookupLimiter = new RateLimiter(30, 60 * 60 * 1000);
