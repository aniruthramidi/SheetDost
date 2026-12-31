import { NextRequest, NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth/session";
import { retryFailed } from "@/lib/sync/service";
type Ctx = { params: Promise<{ workspaceId: string; runId: string }> };
export async function POST(_r: NextRequest, { params }: Ctx) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { workspaceId, runId } = await params;
  try { return NextResponse.json(await retryFailed(userId, workspaceId, runId), { status: 202 }); }
  catch (e) { const m = e instanceof Error ? e.message : "failed";
    return NextResponse.json({ error: m }, { status: m === "FORBIDDEN" ? 403 : m === "NOT_FOUND" ? 404 : 400 }); }
}
