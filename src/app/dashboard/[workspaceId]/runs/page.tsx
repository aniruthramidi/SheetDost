import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { listRuns } from "@/lib/sync/service";
import { RunsClient } from "./client";
export const dynamic = "force-dynamic";
export default async function RunsPage({ params, searchParams }:
  { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ syncId?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const { workspaceId } = await params; const { syncId } = await searchParams;
  let runs; try { runs = await listRuns(session.user.id, workspaceId, { syncId }); }
  catch { redirect("/dashboard"); }
  return (<main className="mx-auto max-w-4xl px-6 py-12">
    <h1 className="text-2xl font-bold">Run history</h1>
    <p className="mt-1 text-sm text-zinc-600">Every sync run, newest first. Click a run to see row-by-row results and retry failed rows.</p>
    <RunsClient workspaceId={workspaceId} syncId={syncId} initial={JSON.parse(JSON.stringify(runs))} />
  </main>);
}
