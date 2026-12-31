import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sessionUserId } from "@/lib/auth/session";
import { updateSync, deleteSync, previewSync, startRun } from "@/lib/sync/service";
type Ctx = { params: Promise<{ workspaceId: string; syncId: string }> };
const body = z.object({
  action: z.enum(["update", "dry-run", "run"]).default("update"),
  name: z.string().min(1).max(80).optional(), spreadsheet: z.string().max(500).optional(),
  spreadsheetName: z.string().max(200).optional(), sheetTab: z.string().max(200).optional(),
  zohoModule: z.enum(["Contacts", "Leads"]).optional(), uniqueKeyField: z.string().max(100).optional(),
  blankOverwrite: z.boolean().optional(), emailAlerts: z.boolean().optional(), headerRow: z.number().int().min(1).max(20).optional(),
  schedule: z.enum(["manual", "hourly", "every6h", "daily", "weekly"]).optional(),
  mappings: z.array(z.object({ sourceColumn: z.string().min(1), destField: z.string().min(1) })).max(100).optional(),
});
export async function POST(req: NextRequest, { params }: Ctx) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { workspaceId, syncId } = await params;
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid input" }, { status: 400 });
  try {
    if (parsed.data.action === "dry-run") return NextResponse.json(await previewSync(userId, workspaceId, syncId));
    if (parsed.data.action === "run") return NextResponse.json(await startRun(userId, workspaceId, syncId), { status: 202 });
    return NextResponse.json(await updateSync(userId, workspaceId, syncId, parsed.data));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "failed";
    return NextResponse.json({ error: msg }, { status: msg === "FORBIDDEN" ? 403 : msg === "NOT_FOUND" ? 404 : 400 });
  }
}
export async function DELETE(_r: NextRequest, { params }: Ctx) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { workspaceId, syncId } = await params;
  try { await deleteSync(userId, workspaceId, syncId); return NextResponse.json({ deleted: true }); }
  catch { return NextResponse.json({ error: "forbidden" }, { status: 403 }); }
}
