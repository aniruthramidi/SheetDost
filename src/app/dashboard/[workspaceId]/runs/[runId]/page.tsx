import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { getRun } from "@/lib/sync/service";
import { RunClient } from "./client";
export const dynamic = "force-dynamic";
export default async function RunPage({ params }: { params: Promise<{ workspaceId: string; runId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const { workspaceId, runId } = await params;
  let run; try { run = await getRun(session.user.id, workspaceId, runId); }
  catch { redirect(`/dashboard/${workspaceId}/runs`); }
  return (<main className="mx-auto max-w-4xl px-6 py-12">
    <a className="text-sm underline" href={`/dashboard/${workspaceId}/runs`}>← Run history</a>
    <h1 className="mt-2 text-2xl font-bold">Run details</h1>
    <RunClient workspaceId={workspaceId} initial={JSON.parse(JSON.stringify(run))} />
  </main>);
}
