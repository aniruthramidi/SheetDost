"use client";
import { useEffect, useState, useCallback } from "react";
import { Aricon, iconRefresh, iconRotateRight, iconFilter, iconToggleOn, iconToggleOff, iconCheck, iconClose, iconLoader } from "@aricons/react";
const statusIcon = (s: string) => s === "SUCCEEDED" ? iconCheck : s === "FAILED" ? iconClose : iconLoader;
type Run = { id: string; status: string; trigger: string; totalRows: number;
  createdCount: number; updatedCount: number; failedCount: number; unchangedCount: number;
  error?: string | null; createdAt: string; retryOfRunId?: string | null;
  sync: { id: string; name: string } };
const badge = (s: string) => s === "SUCCEEDED" ? "text-green-700" : s === "FAILED" ? "text-red-700"
  : s === "PARTIAL" ? "text-amber-700" : "text-zinc-600";
export function RunsClient({ workspaceId, initial, syncId }: { workspaceId: string; initial: Run[]; syncId?: string }) {
  const [runs, setRuns] = useState(initial); const [status, setStatus] = useState("");
  const [msg, setMsg] = useState("");
  const refresh = useCallback(async () => {
    const q = new URLSearchParams(); if (syncId) q.set("syncId", syncId); if (status) q.set("status", status);
    const r = await fetch(`/api/workspaces/${workspaceId}/runs?${q}`);
    if (r.ok) setRuns((await r.json()).runs);
  }, [workspaceId, syncId, status]);
  useEffect(() => { refresh(); }, [refresh]);
  // Poll while anything is queued/running.
  useEffect(() => { if (!runs.some((r) => r.status === "QUEUED" || r.status === "RUNNING")) return;
    const t = setInterval(refresh, 4000); return () => clearInterval(t); }, [runs, refresh]);
  async function toggleAlerts(on: boolean) {
    const r = await fetch(`/api/workspaces/${workspaceId}/runs`, { method: "PATCH",
      headers: { "content-type": "application/json" }, body: JSON.stringify({ emailAlerts: on }) });
    setMsg(r.ok ? `Workspace email alerts ${on ? "on" : "off"}.` : "Could not change alerts (admins only).");
  }
  return (<div>
    <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-1"><Aricon icon={iconFilter} size={15} />Show <select className="border rounded px-2 py-1" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All runs</option>{["QUEUED","RUNNING","SUCCEEDED","PARTIAL","FAILED"].map((s) =>
          <option key={s} value={s}>{s.toLowerCase()}</option>)}</select></label>
      <button className="flex items-center gap-1 underline" onClick={refresh}><Aricon icon={iconRefresh} size={15} morph={{ states: { hover: iconRotateRight } }} />Refresh</button>
      <span className="text-zinc-600">Email alerts for failed runs:</span>
      <button className="flex items-center gap-1 underline" onClick={() => toggleAlerts(true)}><Aricon icon={iconToggleOn} size={16} morph={{ states: { hover: iconToggleOff } }} />On</button>
      <button className="flex items-center gap-1 underline" onClick={() => toggleAlerts(false)}><Aricon icon={iconToggleOff} size={16} morph={{ states: { hover: iconToggleOn } }} />Off</button>
    </div>
    {msg && <p className="mt-2 text-sm">{msg}</p>}
    {!runs.length && <p className="mt-6 text-zinc-600">No runs yet. Run a sync and its history will appear here.</p>}
    <ul className="mt-4 space-y-2">{runs.map((r) => (
      <li key={r.id} className="border rounded p-3 text-sm">
        <a className="font-medium underline" href={`/dashboard/${workspaceId}/runs/${r.id}`}>{r.sync.name}</a>
        <span className={`ml-2 inline-flex items-center gap-1 font-medium ${badge(r.status)}`}><Aricon icon={statusIcon(r.status)} size={14} morph={r.status === "RUNNING" || r.status === "QUEUED" ? { state: "spin", states: { spin: { icon: iconLoader, type: "spin", loop: true } } } : undefined} />{r.status.toLowerCase()}</span>
        <span className="text-zinc-600"> · {new Date(r.createdAt).toLocaleString()} · {r.trigger}
          {r.retryOfRunId ? " (retry of failed rows)" : ""}</span>
        <div className="text-zinc-600">{r.totalRows} rows · {r.createdCount} created · {r.updatedCount} updated
          · {r.unchangedCount} unchanged · {r.failedCount} failed</div>
        {r.error && <div className="text-red-700">{r.error}</div>}
      </li>))}</ul>
  </div>);
}
