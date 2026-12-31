import { createHash } from "crypto";
import type { DestField, DestinationConnector, SourceRow } from "../connectors/types";
import { withRetry, type RetryOpts } from "./retry";

// Core sync engine. Rules (beta spec):
// - Idempotent: RecordLink (uniqueKey -> destRecordId + rowHash) decides
//   create/update/unchanged; re-runs never duplicate.
// - Only new/changed rows are sent (hash comparison).
// - Never deletes CRM records (no delete path exists here or in connectors).
// - Blank cells do not overwrite CRM values by default (excluded from the
//   payload AND the hash); blankOverwrite=true sends blanks explicitly.
// - Rows validated before sending; one bad row never stops the run.
// - Batch upsert (Zoho max 100 records/call) with backoff on 429/5xx.
export interface Mapping { sourceColumn: string; destField: string }
export interface RecordLinkLike { uniqueKey: string; destRecordId: string; rowHash: string }
export type Decision = "create" | "update" | "unchanged" | "invalid";
export interface PlannedRow {
  rowIndex: number; decision: Decision; uniqueKey?: string;
  payload: Record<string, string>; hash: string; errors: string[];
  destRecordId?: string;
}
export interface SyncConfig {
  mappings: Mapping[]; uniqueKeyField: string; // destination field, e.g. Email
  destFields?: DestField[]; blankOverwrite?: boolean;
}
export function mapRow(values: Record<string, string>, cfg: SyncConfig): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of cfg.mappings) {
    const raw = values[m.sourceColumn];
    const v = raw === undefined ? "" : String(raw).trim();
    if (v === "" && !cfg.blankOverwrite) continue; // blank never overwrites
    out[m.destField] = v;
  }
  return out;
}
export function payloadHash(payload: Record<string, string>): string {
  const sorted = Object.fromEntries(Object.keys(payload).sort().map((k) => [k, payload[k]]));
  return createHash("sha256").update(JSON.stringify(sorted)).digest("hex");
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validatePayload(payload: Record<string, string>, cfg: SyncConfig): string[] {
  const errors: string[] = [];
  if (!payload[cfg.uniqueKeyField]) errors.push(`Missing unique key (${cfg.uniqueKeyField})`);
  for (const f of cfg.destFields ?? []) {
    const v = payload[f.apiName];
    if (f.required && !v) errors.push(`${f.label} is required`);
    if (v && f.type === "email" && !EMAIL.test(v)) errors.push(`${f.label} is not a valid email`);
    if (v && f.type === "phone" && v.replace(/[\s+\-()]/g, "").length < 7)
      errors.push(`${f.label} is not a valid phone number`);
  }
  if (cfg.uniqueKeyField === "Email" && payload.Email && !EMAIL.test(payload.Email)
      && !errors.some((e) => e.includes("valid email")))
    errors.push("Email is not a valid email");
  return [...new Set(errors)];
}
export function planSync(rows: SourceRow[], cfg: SyncConfig,
  links: Map<string, RecordLinkLike>): PlannedRow[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const payload = mapRow(row.values, cfg);
    const hash = payloadHash(payload);
    const uniqueKey = payload[cfg.uniqueKeyField]?.toLowerCase() || undefined;
    const errors = validatePayload(payload, cfg);
    if (uniqueKey && seen.has(uniqueKey)) errors.push(`Duplicate unique key in sheet: ${uniqueKey}`);
    if (uniqueKey) seen.add(uniqueKey);
    if (errors.length) return { rowIndex: row.rowIndex, decision: "invalid" as const, uniqueKey, payload, hash, errors };
    const link = links.get(uniqueKey!);
    if (!link) return { rowIndex: row.rowIndex, decision: "create" as const, uniqueKey, payload, hash, errors };
    if (link.rowHash === hash)
      return { rowIndex: row.rowIndex, decision: "unchanged" as const, uniqueKey, payload, hash, errors, destRecordId: link.destRecordId };
    return { rowIndex: row.rowIndex, decision: "update" as const, uniqueKey, payload, hash, errors, destRecordId: link.destRecordId };
  });
}
export interface DryRunPreview {
  total: number; create: number; update: number; unchanged: number; invalid: number;
  samples: { rowIndex: number; decision: Decision; uniqueKey?: string; errors: string[] }[];
}
export function dryRun(plan: PlannedRow[], sampleSize = 10): DryRunPreview {
  const c = { create: 0, update: 0, unchanged: 0, invalid: 0 };
  for (const p of plan) c[p.decision]++;
  return { total: plan.length, ...c,
    samples: plan.slice(0, sampleSize).map(({ rowIndex, decision, uniqueKey, errors }) =>
      ({ rowIndex, decision, uniqueKey, errors })) };
}
export interface RowOutcome {
  rowIndex: number; uniqueKey?: string;
  status: "CREATED" | "UPDATED" | "UNCHANGED" | "FAILED"; error?: string;
}
export interface ExecuteResult {
  outcomes: RowOutcome[]; created: number; updated: number; unchanged: number; failed: number;
}
export const ZOHO_BATCH_MAX = 100; // zoho.com/crm/developer/docs/api/v8/upsert-records.html
export async function executePlan(plan: PlannedRow[], cfg: SyncConfig & { module: string },
  dest: DestinationConnector,
  saveLink: (link: RecordLinkLike) => Promise<void>,
  opts: { batchSize?: number; retry?: RetryOpts } = {}): Promise<ExecuteResult> {
  const outcomes: RowOutcome[] = [];
  const sendable = plan.filter((p) => p.decision === "create" || p.decision === "update");
  for (const p of plan) {
    if (p.decision === "invalid")
      outcomes.push({ rowIndex: p.rowIndex, uniqueKey: p.uniqueKey, status: "FAILED", error: p.errors.join("; ") });
    else if (p.decision === "unchanged")
      outcomes.push({ rowIndex: p.rowIndex, uniqueKey: p.uniqueKey, status: "UNCHANGED" });
  }
  const batchSize = Math.min(opts.batchSize ?? ZOHO_BATCH_MAX, ZOHO_BATCH_MAX);
  for (let i = 0; i < sendable.length; i += batchSize) {
    const batch = sendable.slice(i, i + batchSize);
    try {
      const results = await withRetry(() => dest.upsertBatch(cfg.module, cfg.uniqueKeyField,
        batch.map((p) => ({ uniqueKey: p.uniqueKey!, fields: p.payload, destRecordId: p.destRecordId }))),
        opts.retry);
      const byKey = new Map(results.map((r) => [r.uniqueKey, r]));
      for (const p of batch) {
        const r = byKey.get(p.uniqueKey!);
        if (r?.ok) {
          await saveLink({ uniqueKey: p.uniqueKey!, destRecordId: r.destRecordId, rowHash: p.hash });
          outcomes.push({ rowIndex: p.rowIndex, uniqueKey: p.uniqueKey,
            status: p.decision === "create" ? "CREATED" : "UPDATED" });
        } else {
          outcomes.push({ rowIndex: p.rowIndex, uniqueKey: p.uniqueKey, status: "FAILED",
            error: r?.error ?? "Destination returned no result for this row" });
        }
      }
    } catch (e) {
      // Whole batch failed after retries: fail those rows, keep going.
      const msg = e instanceof Error ? e.message : "Upsert failed";
      for (const p of batch)
        outcomes.push({ rowIndex: p.rowIndex, uniqueKey: p.uniqueKey, status: "FAILED", error: msg });
    }
  }
  outcomes.sort((a, b) => a.rowIndex - b.rowIndex);
  return { outcomes,
    created: outcomes.filter((o) => o.status === "CREATED").length,
    updated: outcomes.filter((o) => o.status === "UPDATED").length,
    unchanged: outcomes.filter((o) => o.status === "UNCHANGED").length,
    failed: outcomes.filter((o) => o.status === "FAILED").length };
}
// One active run per sync: pure decision used by DB claim + enqueue guard.
export function canStartRun(active: { status: string }[]): boolean {
  return !active.some((r) => r.status === "QUEUED" || r.status === "RUNNING");
}
export const SCHEDULES: Record<string, string | null> = {
  manual: null, hourly: "0 * * * *", every6h: "0 */6 * * *",
  daily: "0 9 * * *", weekly: "0 9 * * 1",
};
