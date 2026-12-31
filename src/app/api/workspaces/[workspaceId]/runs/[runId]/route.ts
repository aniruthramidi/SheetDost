import { NextRequest, NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth/session";
import { getRun } from "@/lib/sync/service";
type Ctx = { params: Promise<{ workspaceId: string; runId: string }> };
export async function GET(req: NextRequest, { params }: Ctx) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { workspaceId, runId } = await params;
  try { return NextResponse.json(await getRun(userId, workspaceId, runId,
    req.nextUrl.searchParams.get("filter") ?? undefined)); }
  catch (e) { const m = e instanceof Error ? e.message : "";
    return NextResponse.json({ error: m || "failed" }, { status: m === "NOT_FOUND" ? 404 : 403 }); }
}
