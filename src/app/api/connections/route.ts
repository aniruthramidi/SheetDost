import { NextRequest, NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth/session";
import { listConnections } from "@/lib/connectors/connections";
import { isMockMode } from "@/lib/oauth/config";
export async function GET(req:NextRequest){
  const userId=await sessionUserId(); if(!userId) return NextResponse.json({error:"unauthorized"},{status:401});
  const workspaceId=req.nextUrl.searchParams.get("workspaceId");
  if(!workspaceId) return NextResponse.json({error:"workspaceId required"},{status:400});
  try{ return NextResponse.json({connections:await listConnections(userId,workspaceId),
    mockMode:{GOOGLE:isMockMode("GOOGLE"),ZOHO:isMockMode("ZOHO")}}); }
  catch{ return NextResponse.json({error:"forbidden"},{status:403}); }
}
