import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sessionUserId, parseProvider } from "@/lib/auth/session";
import { disconnect } from "@/lib/connectors/connections";
export async function POST(req:NextRequest,{params}:{params:Promise<{provider:string}>}){
  const userId=await sessionUserId(); if(!userId) return NextResponse.json({error:"unauthorized"},{status:401});
  const provider=parseProvider((await params).provider);
  if(!provider) return NextResponse.json({error:"unknown provider"},{status:400});
  const parsed=z.object({workspaceId:z.string().min(1)}).safeParse(await req.json().catch(()=>null));
  if(!parsed.success) return NextResponse.json({error:"invalid body"},{status:400});
  try{ return NextResponse.json(await disconnect(userId,parsed.data.workspaceId,provider)); }
  catch{ return NextResponse.json({error:"forbidden"},{status:403}); }
}
