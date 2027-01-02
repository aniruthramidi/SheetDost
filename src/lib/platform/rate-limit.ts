// In-memory sliding-window limiter (per instance; use Redis if you scale
// to multiple web instances — see docs/DEPLOYMENT.md).
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number,
    private maxKeys = 10_000) {}
  check(key: string, now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    const cutoff = now - this.windowMs;
    const tracked = this.hits.has(key);
    const arr = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (arr.length >= this.limit) {
      this.hits.set(key, arr);
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((arr[0] + this.windowMs - now) / 1000)) };
    }
    if (!tracked && this.hits.size >= this.maxKeys) {
      // Memory guard: sweep keys whose window has fully expired. Never
      // clear() everything — flooding distinct keys (e.g. spoofed
      // x-forwarded-for values) would reset the auth limit for everyone,
      // including an attacker already at the cap. If still full, let the
      // new key through untracked rather than evicting an active limit;
      // a fresh key has a fresh budget either way.
      for (const [k, ts] of this.hits)
        if (ts.every((t) => t <= cutoff)) this.hits.delete(k);
      if (this.hits.size >= this.maxKeys)
        return { allowed: true, retryAfterSeconds: 0 };
    }
    arr.push(now); this.hits.set(key, arr);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
