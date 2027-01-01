import type { SourceConnector, SourceRow, SourceTable } from "./types";
import { HttpError, parseRetryAfter } from "../sync/retry";
// Google Sheets API v4 (docs checked 2026-12-31):
// GET https://sheets.googleapis.com/v4/spreadsheets/{id}            metadata/tabs
// GET https://sheets.googleapis.com/v4/spreadsheets/{id}/values/{range}
// Both accept drive.file scope (file must be opened via Picker first).
// https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/get
// Picker: https://developers.google.com/workspace/drive/picker/guides/web-picker-sample
// (setAppId = Cloud project number, setDeveloperKey = API key, drive.file)
type FetchFn = typeof fetch;
export function parseSpreadsheetId(input: string): string | null {
  const s = input.trim();
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(s) ? s : null;
}
// Header row detection: first row (within first 10) with >=2 non-empty cells,
// unless user pinned headerRow (1-based). Returns 0-based index or -1.
export function detectHeaderRow(values: string[][]): number {
  for (let i = 0; i < Math.min(values.length, 10); i++)
    if ((values[i] ?? []).filter((c) => String(c).trim() !== "").length >= 2) return i;
  return values.length ? 0 : -1;
}
export function valuesToRows(values: string[][], headerRow1Based?: number):
  { columns: string[]; rows: SourceRow[] } {
  const h = headerRow1Based ? headerRow1Based - 1 : detectHeaderRow(values);
  if (h < 0 || !values[h]) return { columns: [], rows: [] };
  // Duplicate header names would overwrite each other in the row record
  // (silently losing a column), so suffix repeats: Phone, Phone (2), …
  const seen = new Set<string>();
  const columns = values[h].map((c, i) => {
    const base = String(c).trim() || `Column ${i + 1}`;
    let name = base;
    for (let n = 2; seen.has(name); n++) name = `${base} (${n})`;
    seen.add(name);
    return name;
  });
  const rows: SourceRow[] = [];
  for (let i = h + 1; i < values.length; i++) {
    const cells = values[i] ?? [];
    if (cells.every((c) => String(c ?? "").trim() === "")) continue; // skip blank rows
    const vals: Record<string, string> = {};
    columns.forEach((col, j) => { vals[col] = String(cells[j] ?? ""); });
    rows.push({ rowIndex: i + 1, values: vals });
  }
  return { columns, rows };
}
const quoteTab = (tab: string) => `'${tab.replace(/'/g, "''")}'`;
export class GoogleSheetsConnector implements SourceConnector {
  provider = "GOOGLE"; isMock = false;
  constructor(private getToken: () => Promise<string>, private f: FetchFn = fetch) {}
  private async get(path: string) {
    const res = await this.f(`https://sheets.googleapis.com/v4${path}`, {
      headers: { Authorization: `Bearer ${await this.getToken()}` } });
    if (!res.ok) throw new HttpError(res.status,
      `Google Sheets error ${res.status}`, parseRetryAfter(res.headers.get("retry-after")));
    return res.json() as Promise<Record<string, unknown>>;
  }
  // drive.file cannot list all sheets; Picker (UI) or paste-ID provides the id.
  async listTables(): Promise<SourceTable[]> { return []; }
  async describe(spreadsheetId: string): Promise<SourceTable> {
    const d = await this.get(`/spreadsheets/${encodeURIComponent(spreadsheetId)}` +
      `?fields=properties.title,sheets.properties.title`);
    const sheets = (d.sheets as { properties?: { title?: string } }[]) ?? [];
    return { id: spreadsheetId,
      name: (d.properties as { title?: string })?.title ?? "Spreadsheet",
      tabs: sheets.map((s) => s.properties?.title ?? "").filter(Boolean) };
  }
  private async values(id: string, tab: string): Promise<string[][]> {
    const d = await this.get(`/spreadsheets/${encodeURIComponent(id)}/values/` +
      encodeURIComponent(quoteTab(tab)));
    return (d.values as string[][]) ?? [];
  }
  async listColumns(id: string, tab: string) {
    return valuesToRows(await this.values(id, tab)).columns;
  }
  async readRows(id: string, tab: string) {
    return valuesToRows(await this.values(id, tab)).rows;
  }
}
