import { NextRequest, NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth/session";
import { catalog } from "@/lib/sync/service";
export async function GET(req: NextRequest, { params }: { params: Promise<{ workspaceId: string }> }) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  try { return NextResponse.json(await catalog(userId, (await params).workspaceId, {
    spreadsheet: q.get("spreadsheet") ?? undefined, tab: q.get("tab") ?? undefined,
    module: q.get("module") ?? undefined })); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 400 }); }
}
