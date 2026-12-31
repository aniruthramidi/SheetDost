import type { SourceConnector, DestinationConnector, SourceRow } from "./types";
// MOCK connectors until real OAuth credentials exist. Clearly labeled
// isMock=true; UI must show "Mock data" wherever these are used.
export const MOCK_SHEET_ROWS: SourceRow[] = [
  { rowIndex: 2, values: { Name: "Asha Rao", Email: "asha@example.com", Phone: "9999999999", Company: "Acme" } },
  { rowIndex: 3, values: { Name: "Ravi Kumar", Email: "ravi@example.com", Phone: "8888888888", Company: "Beta" } },
  { rowIndex: 4, values: { Name: "Bad Row", Email: "", Phone: "", Company: "" } },
];
export function createMockGoogle(rows: SourceRow[] = MOCK_SHEET_ROWS) {
  return {
    provider: "GOOGLE", isMock: true,
    async listTables() { return [{ id: "mock-sheet-1", name: "Leads (mock)", tabs: ["Sheet1", "Contacts"] }]; },
    async describe(id: string) { return { id, name: "Leads (mock)", tabs: ["Sheet1", "Contacts"] }; },
    async listColumns(_id: string, _tab: string) { void _id; void _tab; return ["Name", "Email", "Phone", "Company"]; },
    async readRows(_id: string, _tab: string) { void _id; void _tab; return rows.map((r) => ({ ...r, values: { ...r.values } })); },
  } satisfies SourceConnector & { describe(id: string): Promise<{ id: string; name: string; tabs: string[] }> };
}
export function createMockZoho() {
  const store = new Map<string, Record<string, string>>();
  return {
    provider: "ZOHO", isMock: true, store,
    async listModules() { return [{ apiName: "Leads", label: "Leads" }, { apiName: "Contacts", label: "Contacts" }]; },
    async listFields(module: string) {
      return [
        { apiName: "Last_Name", label: "Last Name", type: "text", required: true },
        { apiName: "Email", label: "Email", type: "email", required: false },
        { apiName: "Phone", label: "Phone", type: "phone", required: false },
        ...(module === "Leads" ? [{ apiName: "Company", label: "Company", type: "text", required: false }] : []),
      ];
    },
    async upsertBatch(module: string, _k: string, records: { uniqueKey: string; fields: Record<string, string>; destRecordId?: string }[]) {
      return records.map((r) => {
        const id = r.destRecordId ?? `mock-${module}-${r.uniqueKey}`;
        store.set(id, { ...(store.get(id) ?? {}), ...r.fields });
        return { uniqueKey: r.uniqueKey, destRecordId: id, ok: true };
      });
    },
  } satisfies DestinationConnector & { store: Map<string, Record<string, string>> };
}
export const mockGoogleSheets = createMockGoogle();
export const mockZoho = createMockZoho();
