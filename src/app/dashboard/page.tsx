import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { listUserWorkspaces } from "@/lib/workspaces/service";
import { CreateWorkspaceForm } from "./create-workspace-form";
import { OnboardingChecklist } from "./onboarding";
import { prisma } from "@/lib/platform/db";
import { Aricon, iconLayers, iconSwap, iconRefresh, iconList, iconArrowRight } from "@aricons/react";
export const dynamic = "force-dynamic";
function DemoDashboard() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-bold">SheetDost is in demo mode</h1>
      <p className="mt-2 text-zinc-600">Accounts aren&apos;t open yet because the database isn&apos;t connected.
        Your onboarding checklist will live here — meanwhile, walk through it interactively:</p>
      <OnboardingChecklist state={{ hasWorkspace: false, googleConnected: false, zohoConnected: false, syncCount: 0, runCount: 0 }} />
      <a href="/demo" className="mt-6 inline-block rounded-lg bg-zinc-900 px-5 py-2.5 text-white">▶ Try the interactive demo</a>
    </main>
  );
}
export default async function Dashboard() {
  let session;
  try { session = await auth.api.getSession({ headers: await headers() }); }
  catch { return <DemoDashboard />; }
  if (!session) redirect("/login");
  let memberships;
  try { memberships = await listUserWorkspaces(session.user.id); }
  catch { return <DemoDashboard />; }
  const first = memberships[0]?.workspace;
  const [conns, syncCount, runCount] = first ? await Promise.all([
    prisma.connection.findMany({ where: { workspaceId: first.id, status: "CONNECTED" }, select: { provider: true } }),
    prisma.sync.count({ where: { workspaceId: first.id } }),
    prisma.syncRun.count({ where: { sync: { workspaceId: first.id } } }),
  ]) : [[], 0, 0];
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Aricon icon={iconLayers} size={26} morph={{ states: { hover: iconRefresh } }} />Your workspaces</h1>
      <p className="mt-1 text-sm text-zinc-600">Signed in as {session.user.email}</p>
      {memberships.length === 0 ? (
        <p className="mt-8 rounded-lg border border-dashed p-6 text-zinc-600">
          No workspace yet. Create one to connect Google Sheets and Zoho CRM.
        </p>
      ) : (
        <ul className="mt-8 space-y-3">
          {memberships.map((m: { id: string; role: string; workspace: { id: string; name: string } }) => (
            <li key={m.id} className="rounded-lg border bg-white p-4">
              <span className="flex items-center gap-2 font-medium"><Aricon icon={iconLayers} size={18} />{m.workspace.name}</span>
              <span className="ml-2 text-xs uppercase text-zinc-500">{m.role}</span>
              <div className="mt-2 flex gap-4 text-sm">
                <a className="flex items-center gap-1 underline" href={`/dashboard/${m.workspace.id}/connections`}><Aricon icon={iconSwap} size={15} morph={{ states: { hover: iconArrowRight } }} />Connections</a>
                <a className="flex items-center gap-1 underline" href={`/dashboard/${m.workspace.id}/syncs`}><Aricon icon={iconRefresh} size={15} morph={{ states: { hover: iconArrowRight } }} />Syncs</a>
                <a className="flex items-center gap-1 underline" href={`/dashboard/${m.workspace.id}/runs`}><Aricon icon={iconList} size={15} morph={{ states: { hover: iconArrowRight } }} />Run history</a>
              </div>
            </li>
          ))}
        </ul>
      )}
      <OnboardingChecklist workspaceId={first?.id} state={{
        hasWorkspace: memberships.length > 0,
        googleConnected: conns.some((c: { provider: string }) => c.provider === "GOOGLE"),
        zohoConnected: conns.some((c: { provider: string }) => c.provider === "ZOHO"),
        syncCount, runCount }} />
      <CreateWorkspaceForm />
    </main>
  );
}
