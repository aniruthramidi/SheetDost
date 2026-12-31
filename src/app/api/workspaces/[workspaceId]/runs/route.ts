import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sessionUserId } from "@/lib/auth/session";
import { listRuns, setWorkspaceAlerts } from "@/lib/sync/service";
type Ctx = { params: Promise<{ workspaceId: string }> };
export async function GET(req: NextRequest, { params }: Ctx) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  try { return NextResponse.json({ runs: await listRuns(userId, (await params).workspaceId,
    { syncId: q.get("syncId") ?? undefined, status: q.get("status") ?? undefined }) }); }
  catch { return NextResponse.json({ error: "forbidden" }, { status: 403 }); }
}
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = z.object({ emailAlerts: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid input" }, { status: 400 });
  try { return NextResponse.json(await setWorkspaceAlerts(userId, (await params).workspaceId, parsed.data.emailAlerts)); }
  catch { return NextResponse.json({ error: "forbidden" }, { status: 403 }); }
}
