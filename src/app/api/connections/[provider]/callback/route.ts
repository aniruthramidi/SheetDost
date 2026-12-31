import { NextRequest, NextResponse } from "next/server";
import { sessionUserId, parseProvider } from "@/lib/auth/session";
import { requireMembership } from "@/lib/workspaces/service";
import { verifyState } from "@/lib/oauth/state";
import { exchangeGoogleCode } from "@/lib/oauth/google";
import { exchangeZohoCode, validateAccountsServer } from "@/lib/oauth/zoho";
import { saveConnection } from "@/lib/connectors/connections";
import { appUrl } from "@/lib/oauth/config";
export async function GET(req:NextRequest,{params}:{params:Promise<{provider:string}>}){
  const provider=parseProvider((await params).provider);
  const back=(q:string,ws?:string)=>NextResponse.redirect(
    `${appUrl()}/dashboard${ws?`/${ws}/connections`:""}?${q}`);
  if(!provider) return back("error=unknown_provider");
  const sp=req.nextUrl.searchParams;
  if(sp.get("error")) return back(`error=${encodeURIComponent(sp.get("error")!)}`);
  const code=sp.get("code"); if(!code) return back("error=missing_code");
  let state; try{ state=verifyState(sp.get("state")); }catch{ return back("error=invalid_state"); }
  if(state.provider!==provider) return back("error=state_provider_mismatch",state.workspaceId);
  const userId=await sessionUserId();
  if(!userId||userId!==state.userId) return back("error=session_mismatch",state.workspaceId);
  try{
    await requireMembership(userId,state.workspaceId,"ADMIN");
    if(provider==="GOOGLE"){
      const t=await exchangeGoogleCode(code);
      if(!t.refreshToken) return back("error=no_refresh_token_reconnect",state.workspaceId);
      await saveConnection(state.workspaceId,provider,t,"Google Sheets");
    }else{
      const accounts=validateAccountsServer(sp.get("accounts-server"),sp.get("location"));
      const t=await exchangeZohoCode(code,accounts);
      if(!t.refreshToken) return back("error=no_refresh_token_reconnect",state.workspaceId);
      await saveConnection(state.workspaceId,provider,t,"Zoho CRM");
    }
    return back(`connected=${provider.toLowerCase()}`,state.workspaceId);
  }catch(e){
    return back(`error=${encodeURIComponent(e instanceof Error?e.message:"connect_failed")}`,state.workspaceId);
  }
}
