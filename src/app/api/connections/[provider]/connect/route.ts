import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sessionUserId, parseProvider } from "@/lib/auth/session";
import { requireMembership } from "@/lib/workspaces/service";
import { isMockMode } from "@/lib/oauth/config";
import { signState } from "@/lib/oauth/state";
import { googleAuthUrl } from "@/lib/oauth/google";
import { zohoAuthUrl } from "@/lib/oauth/zoho";
import { saveMockConnection } from "@/lib/connectors/connections";
export async function POST(req:NextRequest,{params}:{params:Promise<{provider:string}>}){
  const userId=await sessionUserId(); if(!userId) return NextResponse.json({error:"unauthorized"},{status:401});
  const provider=parseProvider((await params).provider);
  if(!provider) return NextResponse.json({error:"unknown provider"},{status:400});
  const parsed=z.object({workspaceId:z.string().min(1),region:z.string().max(4).optional()})
    .safeParse(await req.json().catch(()=>null));
  if(!parsed.success) return NextResponse.json({error:"invalid body"},{status:400});
  try{ await requireMembership(userId,parsed.data.workspaceId,"ADMIN"); }
  catch{ return NextResponse.json({error:"forbidden"},{status:403}); }
  if(isMockMode(provider)){
    await saveMockConnection(userId,parsed.data.workspaceId,provider);
    return NextResponse.json({mock:true,message:"Mock connection created — no credentials configured in .env"});
  }
  const state=signState({userId,workspaceId:parsed.data.workspaceId,provider});
  const url=provider==="GOOGLE"?googleAuthUrl(state):zohoAuthUrl(state,parsed.data.region||"us");
  return NextResponse.json({mock:false,url});
}
