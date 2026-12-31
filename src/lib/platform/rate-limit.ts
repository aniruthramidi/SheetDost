// In-memory sliding-window limiter (per instance; use Redis if you scale
// to multiple web instances — see docs/DEPLOYMENT.md).
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number) {}
  check(key: string, now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    const cutoff = now - this.windowMs;
    const arr = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (arr.length >= this.limit) {
      this.hits.set(key, arr);
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((arr[0] + this.windowMs - now) / 1000)) };
    }
    arr.push(now); this.hits.set(key, arr);
    if (this.hits.size > 10000) this.hits.clear(); // crude memory guard
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
