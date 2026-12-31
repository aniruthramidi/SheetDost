import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth/server";
import { createWorkspace, listUserWorkspaces } from "@/lib/workspaces/service";
async function sessionUserId() {
  const s = await auth.api.getSession({ headers: await headers() });
  return s?.user.id;
}
export async function GET() {
  const userId = await sessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await listUserWorkspaces(userId));
}
export async function POST(req: NextRequest) {
  const userId = await sessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = z.object({ name: z.string().min(1).max(80) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid name" }, { status: 400 });
  return NextResponse.json(await createWorkspace(userId, parsed.data.name), { status: 201 });
}
