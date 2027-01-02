// Retry temporary errors with exponential backoff + jitter, respecting
// Retry-After. Zoho returns 429 TOO_MANY_REQUESTS on credit/concurrency
// limits (zoho.com/crm/developer/docs/api/v8/api-limits.html); Google APIs
// likewise use 429/5xx for transient failures. Non-retryable 4xx fail fast.
export class HttpError extends Error {
  constructor(public status: number, message: string, public retryAfterMs?: number) {
    super(message); this.name = "HttpError";
  }
}
export function parseRetryAfter(v: string | null, now = Date.now()): number | undefined {
  if (!v?.trim()) return undefined;
  const s = v.trim();
  // RFC 9110 delay-seconds is a non-negative integer. Number() alone would
  // also accept "", "1.5", "-5" and "0x10", turning a malformed/empty header
  // into a 0ms wait (immediate retry) instead of the exponential backoff.
  if (/^\d+$/.test(s)) return Number(s) * 1000;
  // HTTP-date form only: Date.parse alone also accepts junk like "1.5"
  // (a past date), which would again collapse to a 0ms wait.
  if (!/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(s)) return undefined;
  const t = Date.parse(s);
  return Number.isNaN(t) ? undefined : Math.max(0, t - now);
}
export function isRetryable(e: unknown): boolean {
  if (e instanceof HttpError) return e.status === 429 || e.status >= 500;
  // Network-level failures (fetch TypeError) are temporary.
  return e instanceof TypeError;
}
export interface RetryOpts {
  maxAttempts?: number; baseMs?: number; maxMs?: number;
  sleep?: (ms: number) => Promise<void>; random?: () => number;
}
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOpts = {}): Promise<T> {
  const max = opts.maxAttempts ?? 4, base = opts.baseMs ?? 500, cap = opts.maxMs ?? 30_000;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const rand = opts.random ?? Math.random;
  let last: unknown;
  for (let attempt = 1; attempt <= max; attempt++) {
    try { return await fn(); } catch (e) {
      last = e;
      if (!isRetryable(e) || attempt === max) throw e;
      const backoff = Math.min(cap, base * 2 ** (attempt - 1));
      const jittered = backoff * (0.5 + rand() / 2);
      const retryAfter = e instanceof HttpError ? e.retryAfterMs : undefined;
      await sleep(Math.max(jittered, Math.min(retryAfter ?? 0, cap)));
    }
  }
  throw last;
}
