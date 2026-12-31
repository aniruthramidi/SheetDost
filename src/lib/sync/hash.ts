import { createHash } from "crypto";
// Canonical row hash: sorted keys, trimmed strings, blanks normalized to null.
// Blank cells never overwrite CRM values, so blanks are excluded from the hash
// payload the engine sends; change detection compares this hash to RecordLink.rowHash.
export function normalizeRow(row: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of Object.keys(row).sort()) {
    const v = row[k];
    if (v === null || v === undefined) continue;
    const s = String(v).trim();
    if (s === "") continue;
    out[k] = s;
  }
  return out;
}
export function rowHash(row: Record<string, unknown>): string {
  return createHash("sha256").update(JSON.stringify(normalizeRow(row))).digest("hex");
}
export type RowDecision = "create" | "update" | "unchanged" | "invalid";
export function decideRow(
  row: Record<string, unknown>,
  uniqueKeyField: string,
  existing: { destRecordId: string; rowHash: string } | undefined,
): { decision: RowDecision; uniqueKey?: string; hash: string; payload: Record<string, string> } {
  const payload = normalizeRow(row);
  const hash = rowHash(row);
  const uniqueKey = payload[uniqueKeyField];
  if (!uniqueKey) return { decision: "invalid", hash, payload };
  if (!existing) return { decision: "create", uniqueKey, hash, payload };
  if (existing.rowHash === hash) return { decision: "unchanged", uniqueKey, hash, payload };
  return { decision: "update", uniqueKey, hash, payload };
}
