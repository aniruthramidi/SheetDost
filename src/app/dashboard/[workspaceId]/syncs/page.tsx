import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { listSyncs } from "@/lib/sync/service";
import { SyncsClient } from "./client";
export const dynamic = "force-dynamic";
export default async function SyncsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const { workspaceId } = await params;
  let syncs; try { syncs = await listSyncs(session.user.id, workspaceId); }
  catch { redirect("/dashboard"); }
  return (<main className="mx-auto max-w-4xl px-6 py-12">
    <h1 className="text-2xl font-bold">Syncs</h1>
    <p className="mt-1 text-sm text-zinc-600">Google Sheets → Zoho CRM, one-way. Re-runs update, never duplicate, never delete.</p>
    <SyncsClient workspaceId={workspaceId} initial={JSON.parse(JSON.stringify(syncs))} />
  </main>);
}
