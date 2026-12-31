"use client";
import { useEffect, useState, useCallback } from "react";
import { Aricon, iconRefresh, iconRotateRight, iconRedo, iconCheck, iconFilter, iconClose } from "@aricons/react";
type Row = { id: string; rowIndex: number; uniqueKey?: string | null; status: string; error?: string | null };
type Run = { id: string; status: string; trigger: string; totalRows: number; createdCount: number;
  updatedCount: number; failedCount: number; unchangedCount: number; error?: string | null;
  createdAt: string; sync: { name: string }; rowResults: Row[] };
export function RunClient({ workspaceId, initial }: { workspaceId: string; initial: Run }) {
  const [run, setRun] = useState(initial); const [failedOnly, setFailedOnly] = useState(false);
  const [msg, setMsg] = useState("");
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/workspaces/${workspaceId}/runs/${initial.id}${failedOnly ? "?filter=failed" : ""}`);
    if (r.ok) setRun(await r.json());
  }, [workspaceId, initial.id, failedOnly]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (run.status !== "QUEUED" && run.status !== "RUNNING") return;
    const t = setInterval(refresh, 4000); return () => clearInterval(t); }, [run.status, refresh]);
  async function retry() {
    setMsg("Starting retry…");
    const r = await fetch(`/api/workspaces/${workspaceId}/runs/${run.id}/retry`, { method: "POST" });
    const d = await r.json().catch(() => ({}));
    setMsg(r.ok ? `Retry started for ${d.retryKeys} failed row(s). It is safe — no duplicates.`
      : (d.error ?? "Retry could not start."));
  }
  return (<div className="text-sm">
    <p className="mt-2"><b>{run.sync.name}</b> · {run.status.toLowerCase()} · {new Date(run.createdAt).toLocaleString()} · {run.trigger}</p>
    <p className="text-zinc-600">{run.totalRows} rows · {run.createdCount} created · {run.updatedCount} updated · {run.unchangedCount} unchanged · {run.failedCount} failed</p>
    {run.error && <p className="mt-2 text-red-700">{run.error}</p>}
    <div className="mt-4 flex gap-3">
      <label className="flex items-center gap-1"><Aricon icon={iconFilter} size={15} /><input type="checkbox" checked={failedOnly} onChange={(e) => setFailedOnly(e.target.checked)} /> Failed rows only</label>
      <button className="flex items-center gap-1 underline" onClick={refresh}><Aricon icon={iconRefresh} size={15} morph={{ states: { hover: iconRotateRight } }} />Refresh</button>
      {run.failedCount > 0 && <button className="flex items-center gap-2 border rounded px-3 py-1" onClick={retry}><Aricon icon={iconRedo} size={15} morph={{ states: { hover: iconCheck } }} />Retry failed rows</button>}
    </div>
    {msg && <p className="mt-2">{msg}</p>}
    {!run.rowResults.length && <p className="mt-4 text-zinc-600">No row results{failedOnly ? " failed" : ""}.</p>}
    <table className="mt-4 w-full text-left"><thead><tr className="text-zinc-500">
      <th className="py-1">Sheet row</th><th>Key</th><th>Result</th><th>What to do</th></tr></thead>
      <tbody>{run.rowResults.map((r) => (<tr key={r.id} className="border-t align-top">
        <td className="py-1">{r.rowIndex}</td><td>{r.uniqueKey ?? "—"}</td>
        <td className={r.status === "FAILED" ? "text-red-700" : ""}><span className="inline-flex items-center gap-1"><Aricon icon={r.status === "FAILED" ? iconClose : iconCheck} size={13} />{r.status.toLowerCase()}</span></td>
        <td>{r.error ?? ""}</td></tr>))}</tbody></table>
  </div>);
}
