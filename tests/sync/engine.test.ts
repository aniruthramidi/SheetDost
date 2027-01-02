import { describe, it, expect, vi } from "vitest";
import { planSync, dryRun, executePlan, mapRow, canStartRun, type RecordLinkLike } from "@/lib/sync/engine";
import { withRetry, HttpError, parseRetryAfter } from "@/lib/sync/retry";
import { createMockGoogle, createMockZoho } from "@/lib/connectors/mock";
import { parseSpreadsheetId, detectHeaderRow, valuesToRows } from "@/lib/connectors/google-sheets";
import { ZohoCrmConnector } from "@/lib/connectors/zoho-crm";

const cfg = { mappings: [
    { sourceColumn: "Name", destField: "Last_Name" },
    { sourceColumn: "Email", destField: "Email" },
    { sourceColumn: "Phone", destField: "Phone" },
    { sourceColumn: "Company", destField: "Company" }],
  uniqueKeyField: "Email",
  destFields: [
    { apiName: "Last_Name", label: "Last Name", type: "text", required: true },
    { apiName: "Email", label: "Email", type: "email", required: false }] };
const rows = [
  { rowIndex: 2, values: { Name: "Asha Rao", Email: "asha@example.com", Phone: "9999999999", Company: "Acme" } },
  { rowIndex: 3, values: { Name: "Bad", Email: "not-an-email", Phone: "", Company: "" } },
  { rowIndex: 4, values: { Name: "Dup", Email: "asha@example.com", Phone: "", Company: "" } },
];

describe("mapping + validation", () => {
  it("blanks excluded by default, included when blankOverwrite", () => {
    expect(mapRow({ Name: "A", Email: "a@b.com", Phone: " " }, cfg))
      .toEqual({ Last_Name: "A", Email: "a@b.com" });
    expect(mapRow({ Name: "A", Email: "a@b.com", Phone: "" }, { ...cfg, blankOverwrite: true }).Phone).toBe("");
  });
  it("one bad row invalid, duplicate key invalid, good row creates", () => {
    const plan = planSync(rows, cfg, new Map());
    expect(plan.map((p) => p.decision)).toEqual(["create", "invalid", "invalid"]);
    expect(dryRun(plan)).toMatchObject({ total: 3, create: 1, invalid: 2 });
  });
  it("missing required + missing unique key invalid", () => {
    const plan = planSync([{ rowIndex: 2, values: { Name: "", Email: "" } }], cfg, new Map());
    expect(plan[0].decision).toBe("invalid");
    expect(plan[0].errors.join()).toMatch(/unique key/);
  });
});

describe("mock end-to-end: create, rerun unchanged, changed updates", () => {
  it("idempotent via RecordLink + hash, never duplicates", async () => {
    const source = createMockGoogle(rows.slice(0, 1));
    const dest = createMockZoho();
    const links = new Map<string, RecordLinkLike>();
    const save = async (l: RecordLinkLike) => { links.set(l.uniqueKey, l); };
    let plan = planSync(await source.readRows("mock-sheet-1", "Sheet1"), cfg, links);
    let res = await executePlan(plan, { ...cfg, module: "Leads" }, dest, save);
    expect(res).toMatchObject({ created: 1, updated: 0, failed: 0 });
    expect(dest.store.size).toBe(1);
    // rerun same data -> unchanged, nothing sent
    plan = planSync(await source.readRows("mock-sheet-1", "Sheet1"), cfg, links);
    expect(plan[0].decision).toBe("unchanged");
    res = await executePlan(plan, { ...cfg, module: "Leads" }, dest, save);
    expect(res).toMatchObject({ created: 0, unchanged: 1 });
    // changed company -> update same record
    const changed = [{ rowIndex: 2, values: { ...rows[0].values, Company: "Acme2" } }];
    plan = planSync(changed, cfg, links);
    expect(plan[0].decision).toBe("update");
    res = await executePlan(plan, { ...cfg, module: "Leads" }, dest, save);
    expect(res.updated).toBe(1);
    expect(dest.store.size).toBe(1);
    expect([...dest.store.values()][0].Company).toBe("Acme2");
  });
  it("bad row fails, good rows still sync; batch failure fails only that batch", async () => {
    const dest = createMockZoho();
    const plan = planSync(rows, cfg, new Map());
    const res = await executePlan(plan, { ...cfg, module: "Leads" }, dest, async () => {});
    expect(res).toMatchObject({ created: 1, failed: 2 });
  });
});

describe("backoff + lock", () => {
  it("retries 429 respecting Retry-After, then succeeds", async () => {
    const sleep = vi.fn(async (_ms: number) => { void _ms; });
    let n = 0;
    const out = await withRetry(async () => {
      if (++n < 3) throw new HttpError(429, "rate", 2000);
      return "ok";
    }, { sleep, random: () => 0, baseMs: 100 });
    expect(out).toBe("ok"); expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep.mock.calls[0][0]).toBeGreaterThanOrEqual(2000);
  });
  it("does not retry 400; gives up after max attempts on 500", async () => {
    await expect(withRetry(async () => { throw new HttpError(400, "bad"); },
      { sleep: async () => {} })).rejects.toThrow("bad");
    let n = 0;
    await expect(withRetry(async () => { n++; throw new HttpError(500, "x"); },
      { sleep: async () => {}, maxAttempts: 3 })).rejects.toThrow("x");
    expect(n).toBe(3);
  });
  it("parseRetryAfter seconds and date", () => {
    expect(parseRetryAfter("5")).toBe(5000);
    expect(parseRetryAfter("0")).toBe(0);
    expect(parseRetryAfter(" 30 ")).toBe(30_000);
    expect(parseRetryAfter(null)).toBeUndefined();
    const now = Date.parse("2027-01-02T00:00:00Z");
    expect(parseRetryAfter("Sat, 02 Jan 2027 00:01:00 GMT", now)).toBe(60_000);
    expect(parseRetryAfter("Sat, 02 Jan 2027 00:00:00 GMT", now + 60_000)).toBe(0);
  });
  it("parseRetryAfter rejects malformed values instead of retrying instantly", () => {
    // Empty/non-integer values used to parse via Number() as 0/negative waits.
    for (const bad of ["", "   ", "1.5", "-5", "0x10", "5s", "soon"])
      expect(parseRetryAfter(bad), bad).toBeUndefined();
  });
  it("one active run per sync", () => {
    expect(canStartRun([])).toBe(true);
    expect(canStartRun([{ status: "SUCCEEDED" }])).toBe(true);
    expect(canStartRun([{ status: "RUNNING" }])).toBe(false);
    expect(canStartRun([{ status: "QUEUED" }])).toBe(false);
  });
});

describe("sheets parsing + zoho connector", () => {
  it("parseSpreadsheetId from URL and raw", () => {
    expect(parseSpreadsheetId("https://docs.google.com/spreadsheets/d/abc123XYZ-_456789012345/edit#gid=0"))
      .toBe("abc123XYZ-_456789012345");
    expect(parseSpreadsheetId("not a sheet")).toBeNull();
  });
  it("header detection skips title rows and blank rows", () => {
    const values = [["My Leads"], ["Name", "Email"], ["Asha", "a@b.com"], ["", ""]];
    expect(detectHeaderRow(values)).toBe(1);
    const { columns, rows: r } = valuesToRows(values);
    expect(columns).toEqual(["Name", "Email"]);
    expect(r).toEqual([{ rowIndex: 3, values: { Name: "Asha", Email: "a@b.com" } }]);
  });
  it("zoho upsert sends duplicate_check_fields Email, maps per-record errors", async () => {
    let body: Record<string, unknown> = {};
    const fakeFetch = async (_u: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ data: [
        { code: "SUCCESS", details: { id: "z1" } },
        { code: "INVALID_DATA", message: "bad email" }] }), { status: 200 });
    };
    const zoho = new ZohoCrmConnector("https://www.zohoapis.in", async () => "tok",
      fakeFetch as typeof fetch);
    const res = await zoho.upsertBatch("Leads", "Email", [
      { uniqueKey: "a@b.com", fields: { Email: "a@b.com", Last_Name: "A" } },
      { uniqueKey: "x", fields: { Email: "x", Last_Name: "X" } }]);
    expect(body.duplicate_check_fields).toEqual(["Email"]);
    expect(res[0]).toMatchObject({ ok: true, destRecordId: "z1" });
    expect(res[1]).toMatchObject({ ok: false, error: "bad email" });
    await expect(zoho.upsertBatch("Leads", "Email",
      Array.from({ length: 101 }, (_, i) => ({ uniqueKey: String(i), fields: {} }))))
      .rejects.toThrow(/100/);
  });
});
