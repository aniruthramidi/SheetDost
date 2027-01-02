import { describe, it, expect, vi } from "vitest";
import { onboardingSteps, onboardingProgress } from "@/lib/workspaces/onboarding";
import { checkHealth } from "@/lib/platform/health";
import { redact, reportError } from "@/lib/platform/logger";
import { RateLimiter } from "@/lib/platform/rate-limit";

describe("onboarding", () => {
  const base = { hasWorkspace: false, googleConnected: false, zohoConnected: false, syncCount: 0, runCount: 0 };
  it("fresh user: 0%, next is workspace, no workspace links", () => {
    const steps = onboardingSteps(base);
    const p = onboardingProgress(steps);
    expect(p.percent).toBe(0); expect(p.next?.id).toBe("workspace");
    expect(steps[1].href).toBeNull();
  });
  it("mid-flow progress and next step", () => {
    const steps = onboardingSteps({ ...base, hasWorkspace: true, googleConnected: true }, "ws1");
    const p = onboardingProgress(steps);
    expect(p.done).toBe(2); expect(p.percent).toBe(40); expect(p.next?.id).toBe("zoho");
    expect(p.next?.href).toBe("/dashboard/ws1/connections");
  });
  it("complete when run done", () => {
    const p = onboardingProgress(onboardingSteps(
      { hasWorkspace: true, googleConnected: true, zohoConnected: true, syncCount: 1, runCount: 3 }, "ws1"));
    expect(p.complete).toBe(true); expect(p.next).toBeNull();
  });
});
describe("health", () => {
  it("ok when probes pass", async () => {
    const h = await checkHealth({ db: async () => 1, redis: async () => "PONG" });
    expect(h.status).toBe("ok"); expect(h.components).toEqual({ db: "ok", redis: "ok" });
  });
  it("degraded on failure and on timeout, no error detail leaked", async () => {
    const h = await checkHealth({ db: async () => { throw new Error("secret-host"); },
      redis: () => new Promise(() => {}) }, 20);
    expect(h.status).toBe("degraded");
    expect(JSON.stringify(h)).not.toContain("secret-host");
  });
});
describe("logger redaction + error hook", () => {
  it("redacts tokens/secrets/emails recursively, caps strings", () => {
    const out = redact({ accessToken: "abc", nested: { password: "x", ok: "y".repeat(400) },
      email: "a@b.c", count: 3 }) as Record<string, unknown>;
    expect(out.accessToken).toBe("[redacted]"); expect(out.email).toBe("[redacted]");
    expect((out.nested as Record<string, unknown>).password).toBe("[redacted]");
    expect(String((out.nested as Record<string, unknown>).ok).length).toBeLessThan(310);
    expect(out.count).toBe(3);
  });
  it("reportError posts sanitized payload only when webhook set", async () => {
    const fetchFn = vi.fn(async () => new Response("ok"));
    delete process.env.ERROR_WEBHOOK_URL;
    expect(await reportError(new Error("boom"), {}, fetchFn as never)).toBe(false);
    process.env.ERROR_WEBHOOK_URL = "https://example.invalid/hook";
    expect(await reportError(new Error("boom"), { token: "abc", syncId: "s1" }, fetchFn as never)).toBe(true);
    const body = String((fetchFn.mock.calls[0] as unknown[])[1] && JSON.parse(
      ((fetchFn.mock.calls[0] as unknown[])[1] as { body: string }).body).context.token);
    expect(body).toBe("[redacted]");
    delete process.env.ERROR_WEBHOOK_URL;
  });
});
describe("rate limiter", () => {
  it("allows up to limit then blocks with retry-after, window slides", () => {
    const rl = new RateLimiter(3, 60_000);
    expect(rl.check("ip", 0).allowed).toBe(true);
    expect(rl.check("ip", 1000).allowed).toBe(true);
    expect(rl.check("ip", 2000).allowed).toBe(true);
    const blocked = rl.check("ip", 3000);
    expect(blocked.allowed).toBe(false); expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(rl.check("other", 3000).allowed).toBe(true);
    expect(rl.check("ip", 61_000).allowed).toBe(true);
  });
  it("flooding distinct keys does not reset an existing key's limit", () => {
    const rl = new RateLimiter(1, 60_000, 3); // tiny cap to exercise the guard
    expect(rl.check("attacker", 0).allowed).toBe(true);
    expect(rl.check("attacker", 1000).allowed).toBe(false);
    rl.check("a", 1000); rl.check("b", 1000); // map now at cap
    for (let i = 0; i < 20; i++) rl.check(`flood-${i}`, 2000);
    // The old clear()-everything guard reset this to allowed.
    expect(rl.check("attacker", 3000).allowed).toBe(false);
    // Once windows expire, the sweep frees space and new keys are tracked.
    expect(rl.check("new", 61_000).allowed).toBe(true);
    expect(rl.check("new", 62_000).allowed).toBe(false);
  });
});
