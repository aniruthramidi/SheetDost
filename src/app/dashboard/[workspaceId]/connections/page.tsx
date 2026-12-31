import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { listConnections } from "@/lib/connectors/connections";
import { isMockMode } from "@/lib/oauth/config";
import { ConnectionActions } from "./actions";
import { Aricon, iconRows, iconLayers, iconCheck, iconClose, iconSparkle, iconSwap } from "@aricons/react";
export const dynamic="force-dynamic";
export default async function ConnectionsPage({params,searchParams}:
  {params:Promise<{workspaceId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
  const session=await auth.api.getSession({headers:await headers()});
  if(!session) redirect("/login");
  const {workspaceId}=await params; const sp=await searchParams;
  let connections; try{ connections=await listConnections(session.user.id,workspaceId); }
  catch{ redirect("/dashboard"); }
  const cards=[{provider:"GOOGLE" as const,name:"Google Sheets",desc:"Source spreadsheet (read-only via drive.file)"},
               {provider:"ZOHO" as const,name:"Zoho CRM",desc:"Destination: Contacts & Leads (never deletes)"}];
  return(<main className="mx-auto max-w-3xl px-6 py-12">
    <h1 className="flex items-center gap-2 text-2xl font-bold"><Aricon icon={iconSwap} size={26} morph={{ states: { hover: iconCheck } }} />Connections</h1>
    {sp.connected&&<p className="mt-4 flex items-center gap-2 rounded bg-green-50 p-3 text-green-800"><Aricon icon={iconCheck} size={18} />Connected {sp.connected}.</p>}
    {sp.error&&<p className="mt-4 flex items-center gap-2 rounded bg-red-50 p-3 text-red-800"><Aricon icon={iconClose} size={18} />Connection failed: {sp.error}. Please try again.</p>}
    <div className="mt-8 space-y-4">{cards.map(c=>{
      const conn=connections.find((x:typeof connections[number])=>x.provider===c.provider); const mock=isMockMode(c.provider);
      return(<section key={c.provider} className="rounded-lg border bg-white p-5">
        <div className="flex items-center gap-2"><Aricon icon={c.provider==="GOOGLE"?iconRows:iconLayers} size={22} morph={{ states: { hover: iconSwap } }} /><h2 className="font-semibold">{c.name}</h2>
          {conn?.isMock&&<span className="flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"><Aricon icon={iconSparkle} size={12} />Mock</span>}
          {conn&&<span className="rounded bg-zinc-100 px-2 py-0.5 text-xs">{conn.status}</span>}</div>
        <p className="mt-1 text-sm text-zinc-600">{c.desc}</p>
        {mock&&<p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-800">
          Mock mode: {c.provider==="GOOGLE"?"GOOGLE_CLIENT_ID/SECRET":"ZOHO_CLIENT_ID/SECRET"} not set in .env.
          Connecting creates a labeled mock connection; no real account is accessed.</p>}
        {conn?.status==="EXPIRED"&&<p className="mt-2 text-sm text-red-700">{conn.lastError||"Access expired. Reconnect."}</p>}
        {conn?.zohoDomain&&<p className="mt-1 text-xs text-zinc-500">Zoho API domain: {conn.zohoDomain}</p>}
        <ConnectionActions workspaceId={workspaceId} provider={c.provider} connected={!!conn} mock={mock}/>
      </section>);})}
    </div></main>);
}
