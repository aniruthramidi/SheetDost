"use client";
import { useState } from "react";
import { Aricon, iconPlus, iconCheck, iconRefresh, iconEye, iconBolt, iconTrash, iconArrowRight, iconList, iconSettings, iconSparkle, iconRows, iconLayers, iconRotateRight } from "@aricons/react";
// Sync setup: pick sheet (Picker stub / paste URL / mock list) -> tab ->
// Zoho module -> map columns -> unique key -> dry run -> run -> schedule.
// Google Picker needs NEXT_PUBLIC_GOOGLE_PICKER_API_KEY + APP_ID (project
// number); until set, paste-URL fallback is shown. Picker docs:
// developers.google.com/workspace/drive/picker/guides/web-picker-sample
type Sync = { id: string; name: string; spreadsheetId?: string; sheetTab?: string;
  zohoModule?: string; uniqueKeyField?: string; blankOverwrite?: boolean; emailAlerts?: boolean;
  scheduleCron?: string; mappings?: { sourceColumn: string; destField: string }[];
  runs?: { id: string; status: string; createdCount: number; updatedCount: number; failedCount: number }[] };
type Catalog = { isMock?: boolean; tables?: { id: string; name: string; tabs: string[] }[];
  modules?: { apiName: string; label: string }[];
  spreadsheet?: { id: string; name: string; tabs: string[] };
  columns?: string[]; fields?: { apiName: string; label: string; required: boolean }[] };
const pickerReady = Boolean(process.env.NEXT_PUBLIC_GOOGLE_PICKER_API_KEY
  && process.env.NEXT_PUBLIC_GOOGLE_PICKER_APP_ID);
export function SyncsClient({ workspaceId, initial }: { workspaceId: string; initial: Sync[] }) {
  const [syncs, setSyncs] = useState(initial);
  const [name, setName] = useState("");
  const [sel, setSel] = useState<Sync | null>(initial[0] ?? null);
  const [cat, setCat] = useState<Catalog>({});
  const [sheetInput, setSheetInput] = useState("");
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<Record<string, number> | null>(null);
  const api = `/api/workspaces/${workspaceId}`;
  async function call(url: string, init?: RequestInit) {
    const r = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`);
    return d;
  }
  const guard = (fn: () => Promise<void>) => async () => {
    setMsg(""); try { await fn(); } catch (e) { setMsg(e instanceof Error ? e.message : "Failed"); } };
  const refresh = async () => { const d = await call(`${api}/syncs`); setSyncs(d.syncs);
    setSel(d.syncs.find((s: Sync) => s.id === sel?.id) ?? d.syncs[0] ?? null); };
  const loadCatalog = async (q = "") => setCat(await call(`${api}/catalog${q}`));
  const update = async (patch: Record<string, unknown>) => {
    if (!sel) return;
    const d = await call(`${api}/syncs/${sel.id}`, { method: "POST",
      body: JSON.stringify({ action: "update", ...patch }) });
    setSel(d); setMsg("Saved."); };
  const mappings = sel?.mappings ?? [];
  const setMapping = (col: string, dest: string) => {
    const next = mappings.filter((m) => m.sourceColumn !== col);
    if (dest) next.push({ sourceColumn: col, destField: dest });
    return update({ mappings: next });
  };
  return (<div className="mt-8 space-y-6">
    {cat.isMock && <p className="flex items-center gap-2 rounded bg-amber-50 p-3 text-sm text-amber-800"><Aricon icon={iconSparkle} size={16} />
      Mock data: Google/Zoho credentials not configured yet.</p>}
    {msg && <p className="rounded bg-zinc-100 p-3 text-sm">{msg}</p>}
    <section className="rounded-lg border bg-white p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Aricon icon={iconRefresh} size={20} morph={{ states: { hover: iconBolt } }} />Your syncs</h2>
      {syncs.length === 0 && <p className="mt-2 text-sm text-zinc-600">No sync yet. Create one below.</p>}
      <ul className="mt-3 space-y-2">{syncs.map((s) => (
        <li key={s.id}><button className="underline" onClick={() => setSel(s)}>{s.name}</button>
          <span className="ml-2 text-xs text-zinc-500">{s.zohoModule ?? "not configured"}
          {s.runs?.[0] ? ` · last run ${s.runs[0].status}` : ""}</span></li>))}</ul>
      <div className="mt-4 flex gap-2">
        <input className="rounded border px-3 py-2" placeholder="Sync name, e.g. Leads to Zoho"
          value={name} onChange={(e) => setName(e.target.value)} />
        <button className="flex items-center gap-2 rounded bg-black px-4 py-2 text-white" onClick={guard(async () => {
          await call(`${api}/syncs`, { method: "POST", body: JSON.stringify({ name }) });
          setName(""); await refresh(); })}><Aricon icon={iconPlus} size={16} morph={{ states: { hover: iconCheck } }} />Create sync</button>
      </div>
    </section>
    {sel && <section className="space-y-5 rounded-lg border bg-white p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Aricon icon={iconSettings} size={20} morph={{ states: { hover: iconRefresh } }} />Set up: {sel.name}</h2>
      <div>
        <p className="flex items-center gap-2 text-sm font-medium"><Aricon icon={iconRows} size={16} />1. Spreadsheet</p>
        <button className="mt-2 rounded border px-3 py-2 text-sm" disabled={!pickerReady}
          title={pickerReady ? "" : "Set NEXT_PUBLIC_GOOGLE_PICKER_API_KEY and APP_ID"}>
          {pickerReady ? "Pick from Google Drive" : "Google Picker (needs API key + App ID)"}</button>
        <div className="mt-2 flex gap-2">
          <input className="w-full rounded border px-3 py-2" placeholder="…or paste spreadsheet URL / ID"
            value={sheetInput} onChange={(e) => setSheetInput(e.target.value)} />
          <button className="rounded border px-3 py-2 text-sm" onClick={guard(async () => {
            await loadCatalog(`?spreadsheet=${encodeURIComponent(sheetInput)}`);
            await update({ spreadsheet: sheetInput }); })}>Load tabs</button>
        </div>
        {(cat.tables ?? []).map((t) => (
          <button key={t.id} className="mt-2 mr-2 rounded bg-zinc-100 px-3 py-1 text-sm"
            onClick={guard(async () => { await update({ spreadsheet: t.id, spreadsheetName: t.name });
              setCat((c) => ({ ...c, spreadsheet: t })); })}>{t.name}</button>))}
        <button className="mt-2 flex items-center gap-1 text-sm underline" onClick={guard(() => loadCatalog())}><Aricon icon={iconRefresh} size={14} morph={{ states: { hover: iconRotateRight } }} />Refresh lists</button>
      </div>
      <div>
        <p className="text-sm font-medium">2. Tab</p>
        <select className="mt-2 rounded border px-3 py-2" value={sel.sheetTab ?? ""}
          onChange={(e) => guard(async () => { await update({ sheetTab: e.target.value });
            await loadCatalog(`?spreadsheet=${encodeURIComponent(sel.spreadsheetId ?? sheetInput)}&tab=${encodeURIComponent(e.target.value)}${sel.zohoModule ? `&module=${sel.zohoModule}` : ""}`); })()}>
          <option value="">Choose tab…</option>
          {(cat.spreadsheet?.tabs ?? cat.tables?.[0]?.tabs ?? []).map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      <div>
        <p className="flex items-center gap-2 text-sm font-medium"><Aricon icon={iconLayers} size={16} />3. Zoho module</p>
        <select className="mt-2 rounded border px-3 py-2" value={sel.zohoModule ?? ""}
          onChange={(e) => guard(async () => { await update({ zohoModule: e.target.value });
            await loadCatalog(`?module=${e.target.value}${sel.spreadsheetId && sel.sheetTab ? `&spreadsheet=${encodeURIComponent(sel.spreadsheetId)}&tab=${encodeURIComponent(sel.sheetTab)}` : ""}`); })()}>
          <option value="">Choose module…</option>
          {(cat.modules ?? [{ apiName: "Leads", label: "Leads" }, { apiName: "Contacts", label: "Contacts" }])
            .map((m) => <option key={m.apiName} value={m.apiName}>{m.label}</option>)}
        </select>
      </div>
      <div>
        <p className="text-sm font-medium">4. Map columns to Zoho fields</p>
        {(cat.columns ?? []).length === 0 && <p className="mt-1 text-sm text-zinc-600">
          Load a tab first to see its columns.</p>}
        {(cat.columns ?? []).map((col) => (
          <div key={col} className="mt-2 flex items-center gap-3 text-sm">
            <span className="w-40">{col}</span><Aricon icon={iconArrowRight} size={15} />
            <select className="rounded border px-2 py-1"
              value={mappings.find((m) => m.sourceColumn === col)?.destField ?? ""}
              onChange={(e) => guard(() => setMapping(col, e.target.value))()}>
              <option value="">Don&apos;t sync</option>
              {(cat.fields ?? []).map((f) => <option key={f.apiName} value={f.apiName}>
                {f.label}{f.required ? " *" : ""}</option>)}
            </select></div>))}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label>5. Unique key{" "}
          <select className="rounded border px-2 py-1" value={sel.uniqueKeyField ?? ""}
            onChange={(e) => guard(() => update({ uniqueKeyField: e.target.value }))()}>
            <option value="">Choose…</option>
            {[...new Set(mappings.map((m) => m.destField))].map((f) => <option key={f}>{f}</option>)}
          </select></label>
        <label><input type="checkbox" checked={Boolean(sel.blankOverwrite)}
          onChange={(e) => guard(() => update({ blankOverwrite: e.target.checked }))()} />{" "}
          Blank cells overwrite CRM values</label>
        <label><input type="checkbox" checked={sel.emailAlerts !== false}
          onChange={(e) => guard(() => update({ emailAlerts: e.target.checked }))()} />{" "}
          Email me if a run fails</label>
        <a className="flex items-center gap-1 underline" href={`/dashboard/${workspaceId}/runs?syncId=${sel.id}`}><Aricon icon={iconList} size={15} />Run history</a>
        <label>Schedule{" "}
          <select className="rounded border px-2 py-1" defaultValue="manual"
            onChange={(e) => guard(() => update({ schedule: e.target.value }))()}>
            <option value="manual">Manual only</option><option value="hourly">Hourly</option>
            <option value="every6h">Every 6 hours</option><option value="daily">Daily 9am</option>
            <option value="weekly">Weekly</option></select></label>
      </div>
      <div className="flex gap-3">
        <button className="flex items-center gap-2 rounded border px-4 py-2" onClick={guard(async () => {
          setPreview(await call(`${api}/syncs/${sel.id}`, { method: "POST",
            body: JSON.stringify({ action: "dry-run" }) })); })}><Aricon icon={iconEye} size={16} morph={{ states: { hover: iconCheck } }} />Preview (dry run)</button>
        <button className="flex items-center gap-2 rounded bg-black px-4 py-2 text-white" onClick={guard(async () => {
          await call(`${api}/syncs/${sel.id}`, { method: "POST", body: JSON.stringify({ action: "run" }) });
          setMsg("Run queued. Make sure the worker is running (npm run worker)."); await refresh(); })}>
          <Aricon icon={iconBolt} size={16} morph={{ states: { hover: iconRefresh } }} />Run now</button>
        <button className="flex items-center gap-2 rounded border px-4 py-2 text-red-700" onClick={guard(async () => {
          await call(`${api}/syncs/${sel.id}`, { method: "DELETE" }); setSel(null); await refresh(); })}>
          <Aricon icon={iconTrash} size={16} morph={{ states: { hover: iconCheck } }} />Delete sync</button>
      </div>
      {preview && <p className="flex items-center gap-2 rounded bg-green-50 p-3 text-sm text-green-900"><Aricon icon={iconCheck} size={16} />
        Dry run: {preview.create} create, {preview.update} update, {preview.unchanged} unchanged,{" "}
        {preview.invalid} invalid of {preview.total} rows. Nothing was written.</p>}
      {(sel.runs ?? []).length > 0 && <ul className="text-sm text-zinc-600">
        {sel.runs!.map((r) => <li key={r.id}>Run {r.status}: +{r.createdCount} created,
          {" "}{r.updatedCount} updated, {r.failedCount} failed</li>)}</ul>}
    </section>}
  </div>);
}
