import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sessionUserId } from "@/lib/auth/session";
import { listSyncs, createSync } from "@/lib/sync/service";
type Ctx = { params: Promise<{ workspaceId: string }> };
export async function GET(_r: NextRequest, { params }: Ctx) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try { return NextResponse.json({ syncs: await listSyncs(userId, (await params).workspaceId) }); }
  catch { return NextResponse.json({ error: "forbidden" }, { status: 403 }); }
}
export async function POST(req: NextRequest, { params }: Ctx) {
  const userId = await sessionUserId(); if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = z.object({ name: z.string().min(1).max(80) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid name" }, { status: 400 });
  try { return NextResponse.json(await createSync(userId, (await params).workspaceId, parsed.data.name), { status: 201 }); }
  catch { return NextResponse.json({ error: "forbidden" }, { status: 403 }); }
}
