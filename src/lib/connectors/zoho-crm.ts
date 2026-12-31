import type { DestField, DestinationConnector, UpsertResult } from "./types";
import { HttpError, parseRetryAfter } from "../sync/retry";
import { validateApiDomain, zohoApiUrl } from "../oauth/zoho";
// Zoho CRM API v8 (docs checked 2026-12-31):
// GET  {api_domain}/crm/v8/settings/modules          module metadata
// GET  {api_domain}/crm/v8/settings/fields?module=X  field metadata
// POST {api_domain}/crm/v8/{module}/upsert           max 100 records/call,
//   duplicate_check_fields: only system-defined unique (Email for
//   Leads/Contacts) or user-defined unique fields; 1 credit / 10 records.
// https://www.zoho.com/crm/developer/docs/api/v8/upsert-records.html
// https://www.zoho.com/crm/developer/docs/api/v8/field-meta.html
// https://www.zoho.com/crm/developer/docs/api/v8/api-limits.html
type FetchFn = typeof fetch;
const BETA_MODULES = ["Contacts", "Leads"];
export class ZohoCrmConnector implements DestinationConnector {
  provider = "ZOHO"; isMock = false;
  constructor(private apiDomain: string, private getToken: () => Promise<string>,
    private f: FetchFn = fetch) { this.apiDomain = validateApiDomain(apiDomain); }
  private async call(path: string, init: RequestInit = {}) {
    const res = await this.f(zohoApiUrl(this.apiDomain, path), { ...init, headers: {
      Authorization: `Zoho-oauthtoken ${await this.getToken()}`,
      "Content-Type": "application/json", ...(init.headers ?? {}) } });
    const data = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (!res.ok) throw new HttpError(res.status,
      `Zoho error ${res.status}: ${String(data.code ?? data.message ?? "")}`.trim(),
      parseRetryAfter(res.headers.get("retry-after")));
    return data;
  }
  async listModules() {
    const d = await this.call("settings/modules");
    const mods = (d.modules as { api_name: string; plural_label?: string }[]) ?? [];
    return mods.filter((m) => BETA_MODULES.includes(m.api_name))
      .map((m) => ({ apiName: m.api_name, label: m.plural_label ?? m.api_name }));
  }
  async listFields(module: string): Promise<DestField[]> {
    if (!BETA_MODULES.includes(module)) throw new Error(`Module ${module} not in beta scope`);
    const d = await this.call(`settings/fields?module=${encodeURIComponent(module)}`);
    const fields = (d.fields as Record<string, unknown>[]) ?? [];
    return fields.filter((x) => x.view_type !== "quick_create" || true).map((x) => ({
      apiName: String(x.api_name), label: String(x.field_label ?? x.api_name),
      type: String(x.data_type ?? "text"),
      required: Boolean((x.system_mandatory as boolean) || x.required),
    })).filter((x) => !["id", "Created_Time", "Modified_Time"].includes(x.apiName));
  }
  async upsertBatch(module: string, uniqueKeyField: string,
    records: { uniqueKey: string; fields: Record<string, string>; destRecordId?: string }[],
  ): Promise<UpsertResult[]> {
    if (!BETA_MODULES.includes(module)) throw new Error(`Module ${module} not in beta scope`);
    if (records.length > 100) throw new Error("Zoho upsert max 100 records per call");
    const body = {
      data: records.map((r) => ({ ...(r.destRecordId ? { id: r.destRecordId } : {}), ...r.fields })),
      // Only valid for system/user unique fields; Email is system-defined for
      // Contacts/Leads. For other keys RecordLink id above drives the update.
      ...(uniqueKeyField === "Email" ? { duplicate_check_fields: ["Email"] } : {}),
    };
    const d = await this.call(`${module}/upsert`, { method: "POST", body: JSON.stringify(body) });
    const rows = (d.data as Record<string, unknown>[]) ?? [];
    return records.map((r, i) => {
      const row = rows[i] ?? {};
      const details = (row.details as Record<string, unknown>) ?? {};
      const ok = row.code === "SUCCESS" && typeof details.id === "string";
      return { uniqueKey: r.uniqueKey, destRecordId: ok ? String(details.id) : (r.destRecordId ?? ""),
        ok, ...(ok ? {} : { error: String(row.message ?? row.code ?? "Zoho upsert failed") }) };
    });
  }
}
