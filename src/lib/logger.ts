// Structured JSON logging. NEVER log tokens, secrets, passwords or full
// customer records: sensitive keys are redacted recursively, strings capped.
const SENSITIVE = /token|secret|password|passwd|authorization|cookie|api[_-]?key|record|rowdata|email|phone/i;
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (typeof value === "string") return value.length > 300 ? value.slice(0, 300) + "…" : value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>))
      out[k] = SENSITIVE.test(k) ? "[redacted]" : redact(v, depth + 1);
    return out;
  }
  return value;
}
export function log(level: "info" | "warn" | "error", msg: string, meta: Record<string, unknown> = {}) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...(redact(meta) as object) });
  (level === "error" ? console.error : console.log)(line);
}
// Error-reporting hook: set ERROR_WEBHOOK_URL to receive sanitized JSON
// (works with Slack/Discord/custom collectors; Sentry SDK can replace this).
export async function reportError(err: unknown, context: Record<string, unknown> = {},
  fetchFn: typeof fetch = fetch): Promise<boolean> {
  const message = err instanceof Error ? err.message : String(err);
  log("error", message, context);
  const url = process.env.ERROR_WEBHOOK_URL;
  if (!url) return false;
  try {
    await fetchFn(url, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(redact({ service: "sheetdost", message, context,
        ts: new Date().toISOString() })) });
    return true;
  } catch { return false; }
}
