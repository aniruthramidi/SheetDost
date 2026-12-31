"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Aricon, iconSwap, iconCheck, iconClose, iconLoader } from "@aricons/react";
export function ConnectionActions({workspaceId,provider,connected,mock}:
  {workspaceId:string;provider:"GOOGLE"|"ZOHO";connected:boolean;mock:boolean}){
  const router=useRouter(); const [busy,setBusy]=useState(false); const [err,setErr]=useState("");
  const [region,setRegion]=useState("in");
  async function connect(){ setBusy(true); setErr("");
    const r=await fetch(`/api/connections/${provider.toLowerCase()}/connect`,
      {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({workspaceId,region})});
    const d=await r.json().catch(()=>({}));
    if(!r.ok){ setErr(d.error||"Connect failed"); setBusy(false); return; }
    if(d.url) window.location.href=d.url; else { router.refresh(); setBusy(false); } }
  async function disconnect(){ if(!confirm("Disconnect and delete stored tokens?")) return; setBusy(true);
    const r=await fetch(`/api/connections/${provider.toLowerCase()}/disconnect`,
      {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({workspaceId})});
    if(!r.ok) setErr("Disconnect failed"); router.refresh(); setBusy(false); }
  return(<div className="mt-4 flex items-center gap-3">
    {provider==="ZOHO"&&!connected&&(<label className="text-sm">Region{" "}
      <select value={region} onChange={e=>setRegion(e.target.value)} className="rounded border p-1">
        <option value="in">India (.in)</option><option value="us">US (.com)</option>
        <option value="eu">EU (.eu)</option><option value="au">Australia</option>
        <option value="jp">Japan</option><option value="ca">Canada</option>
      </select></label>)}
    {!connected&&<button disabled={busy} onClick={connect}
      className="flex items-center gap-2 rounded bg-black px-4 py-2 text-white disabled:opacity-50">
      <Aricon icon={iconSwap} size={16} morph={{ state: busy ? "busy" : null, states: { busy: { icon: iconLoader, type: "spin", loop: true }, hover: iconCheck } }} />{mock?"Connect (mock)":"Connect"}</button>}
    {connected&&<button disabled={busy} onClick={disconnect}
      className="flex items-center gap-2 rounded border px-4 py-2 disabled:opacity-50"><Aricon icon={iconClose} size={16} morph={{ state: busy ? "busy" : null, states: { busy: { icon: iconLoader, type: "spin", loop: true } } }} />Disconnect</button>}
    {err&&<span className="text-sm text-red-700">{err}</span>}
  </div>);
}
