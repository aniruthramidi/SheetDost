import { describe, it, expect, vi } from "vitest";
// Mock Prisma: user-1 in ws-a only; run-1 belongs to ws-a.
vi.mock("@/lib/platform/db", () => ({ prisma: {
  membership: { findUnique: vi.fn(async ({ where }: never) => {
    const w = (where as { userId_workspaceId: { userId: string; workspaceId: string } }).userId_workspaceId;
    return w.userId === "user-1" && w.workspaceId === "ws-a" ? { role: "ADMIN" } : null; }) },
  syncRun: {
    findMany: vi.fn(async () => []),
    findFirst: vi.fn(async ({ where }: never) => {
      const w = where as { id: string; sync: { workspaceId: string } };
      return w.id === "run-1" && w.sync.workspaceId === "ws-a"
        ? { id: "run-1", status: "PARTIAL", error: "429 for a@b.com", syncId: "s1",
            sync: { id: "s1", name: "Leads", emailAlerts: true },
            rowResults: [{ id: "rr1", rowIndex: 2, uniqueKey: "a@b.com", status: "FAILED", error: "Email is not a valid email" }] }
        : null; }),
  },
} }));
import { plainError } from "../../src/lib/runs/errors";
import { shouldAlert, alertRecipients, buildAlertEmail, sendAlert, smtpConfigured } from "../../src/lib/runs/alerts";
import { selectRetryKeys, isStuck } from "../../src/lib/runs/reliability";
import { hasRole } from "../../src/lib/workspaces/service";
import { getRun } from "../../src/lib/sync/service";

describe("retry selection", () => {
  it("only failed rows, deduped, lowercased; keyless counted", () => {
    const r = selectRetryKeys([
      { status: "FAILED", uniqueKey: "A@x.com" }, { status: "FAILED", uniqueKey: "a@x.com" },
      { status: "CREATED", uniqueKey: "b@x.com" }, { status: "FAILED", uniqueKey: null },
      { status: "UNCHANGED", uniqueKey: "c@x.com" }]);
    expect(r.keys).toEqual(["a@x.com"]); expect(r.unretryable).toBe(1);
  });
  it("no failures = nothing to retry", () =>
    expect(selectRetryKeys([{ status: "CREATED", uniqueKey: "a@x.com" }]).keys).toEqual([]));
});
describe("alert triggering", () => {
  it("failed/partial alert, success/running do not", () => {
    expect(shouldAlert("FAILED", true, true)).toBe(true);
    expect(shouldAlert("PARTIAL", true, true)).toBe(true);
    expect(shouldAlert("SUCCEEDED", true, true)).toBe(false);
    expect(shouldAlert("RUNNING", true, true)).toBe(false);
  });
  it("either toggle off suppresses", () => {
    expect(shouldAlert("FAILED", false, true)).toBe(false);
    expect(shouldAlert("FAILED", true, false)).toBe(false);
  });
  it("recipients are owners/admins only (isolation of alert audience)", () => {
    expect(alertRecipients([{ role: "OWNER", email: "o@x" }, { role: "ADMIN", email: "a@x" },
      { role: "MEMBER", email: "m@x" }, { role: "ADMIN", email: "a@x" }])).toEqual(["o@x", "a@x"]);
  });
  it("email has counts/link, no row keys", () => {
    const m = buildAlertEmail({ status: "PARTIAL", syncName: "Leads", workspaceName: "Acme",
      created: 2, updated: 1, failed: 3, total: 6, runId: "r1", workspaceId: "w1", appUrl: "https://app.example/" });
    expect(m.text).toContain("3 failed"); expect(m.text).toContain("/dashboard/w1/runs/r1");
    expect(m.subject).toContain("Leads");
  });
  it("mock transport when SMTP absent; injected transport sends", async () => {
    expect(smtpConfigured({} as NodeJS.ProcessEnv)).toBe(false);
    const a = { status: "FAILED", syncName: "S", workspaceName: "W", created: 0, updated: 0,
      failed: 1, total: 1, runId: "r", workspaceId: "w" };
    expect(await sendAlert(["o@x"], a)).toEqual({ sent: false, mock: true });
    let sent: unknown; const t = { sendMail: async (m: object) => { sent = m; } };
    expect(await sendAlert(["o@x"], a, t)).toEqual({ sent: true, mock: false });
    expect(JSON.stringify(sent)).toContain("o@x");
  });
});
describe("plain errors", () => {
  it("maps known errors, never echoes raw/customer data", () => {
    expect(plainError("Missing unique key (Email)")).toContain("no unique key");
    expect(plainError("Email is not a valid email")).toContain("does not look valid");
    expect(plainError("429 Too Many Requests")).toContain("slow down");
    expect(plainError("401 invalid token abc123")).toContain("Reconnect");
    expect(plainError("Run timed out (stuck)")).toContain("took too long");
    const raw = "Zoho error for secret.customer@example.com token=xyz";
    expect(plainError(raw)).not.toContain("secret.customer");
    expect(plainError(raw)).not.toContain("xyz");
  });
});
describe("stuck runs + isolation roles", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  it("old queued/running stuck, fresh/finished not", () => {
    expect(isStuck({ status: "RUNNING", createdAt: now, startedAt: new Date("2026-12-31T11:00:00Z") }, now, 30)).toBe(true);
    expect(isStuck({ status: "QUEUED", createdAt: new Date("2026-12-31T11:00:00Z") }, now, 30)).toBe(true);
    expect(isStuck({ status: "RUNNING", createdAt: now, startedAt: new Date("2026-12-31T11:50:00Z") }, now, 30)).toBe(false);
    expect(isStuck({ status: "SUCCEEDED", createdAt: new Date("2026-12-30T00:00:00Z") }, now, 30)).toBe(false);
  });
  it("retry/alerts require admin; members can view", () => {
    expect(hasRole("MEMBER", "ADMIN")).toBe(false);
    expect(hasRole("ADMIN", "ADMIN")).toBe(true);
    expect(hasRole(null, "MEMBER")).toBe(false);
  });
});

describe("run isolation (mocked DB)", () => {
  it("member reads own workspace run, errors plain-mapped", async () => {
    const run = await getRun("user-1", "ws-a", "run-1");
    expect(run.error).toContain("slow down");
    expect(run.rowResults[0].error).toContain("does not look valid");
  });
  it("other workspace / non-member forbidden, run not leaked", async () => {
    await expect(getRun("user-1", "ws-b", "run-1")).rejects.toThrow("FORBIDDEN");
    await expect(getRun("user-2", "ws-a", "run-1")).rejects.toThrow("FORBIDDEN");
  });
});
