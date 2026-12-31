import { prisma } from "../platform/db";
import { encryptToken, decryptToken } from "../platform/crypto";
import { requireMembership } from "../workspaces/service";
import { isMockMode, type Provider } from "../oauth/config";
import { refreshGoogleToken, revokeGoogleToken, type TokenSet } from "../oauth/google";
import { refreshZohoToken, revokeZohoToken, type ZohoTokenSet } from "../oauth/zoho";
// All queries workspace-scoped via requireMembership first. Tokens encrypted
// at rest, never returned to client, never logged.
export async function listConnections(userId:string, workspaceId:string){
  await requireMembership(userId,workspaceId);
  const rows=await prisma.connection.findMany({where:{workspaceId},orderBy:{provider:"asc"}});
  return rows.map((r:typeof rows[number])=>({id:r.id,provider:r.provider,status:r.status,isMock:r.isMock,
    accountLabel:r.accountLabel,scopes:r.scopes,zohoDomain:r.zohoDomain,
    tokenExpiresAt:r.tokenExpiresAt,lastError:r.lastError,updatedAt:r.updatedAt,
    mockMode:isMockMode(r.provider as Provider)}));
}
export async function saveConnection(workspaceId:string, provider:Provider, t:TokenSet|ZohoTokenSet, accountLabel?:string){
  const zoho=t as ZohoTokenSet;
  const data={status:"CONNECTED" as const,isMock:false,lastError:null,
    accessTokenEnc:encryptToken(t.accessToken),
    ...(t.refreshToken?{refreshTokenEnc:encryptToken(t.refreshToken)}:{}),
    tokenExpiresAt:t.expiresAt,scopes:t.scopes,accountLabel:accountLabel??null,
    zohoDomain:provider==="ZOHO"?zoho.apiDomain:null,
    zohoAccountsServer:provider==="ZOHO"?zoho.accountsServer:null};
  return prisma.connection.upsert({where:{workspaceId_provider:{workspaceId,provider}},
    create:{workspaceId,provider,...data},update:data});
}
export async function saveMockConnection(userId:string, workspaceId:string, provider:Provider){
  await requireMembership(userId,workspaceId,"ADMIN");
  if(!isMockMode(provider)) throw new Error("Credentials configured; use real OAuth");
  const data={status:"CONNECTED" as const,isMock:true,accessTokenEnc:null,refreshTokenEnc:null,
    tokenExpiresAt:null,scopes:[],accountLabel:`Mock ${provider==="GOOGLE"?"Google Sheets":"Zoho CRM"} (no credentials)`,
    zohoDomain:provider==="ZOHO"?"https://www.zohoapis.com":null,zohoAccountsServer:null,lastError:null};
  return prisma.connection.upsert({where:{workspaceId_provider:{workspaceId,provider}},
    create:{workspaceId,provider,...data},update:data});
}
export async function disconnect(userId:string, workspaceId:string, provider:Provider){
  await requireMembership(userId,workspaceId,"ADMIN");
  const conn=await prisma.connection.findUnique({where:{workspaceId_provider:{workspaceId,provider}}});
  if(!conn) return {disconnected:true,revoked:false};
  let revoked=false;
  if(!conn.isMock&&(conn.refreshTokenEnc||conn.accessTokenEnc)){
    try{ const tok=decryptToken((conn.refreshTokenEnc||conn.accessTokenEnc)!);
      if(provider==="GOOGLE") await revokeGoogleToken(tok);
      else await revokeZohoToken(tok,conn.zohoAccountsServer||"https://accounts.zoho.com");
      revoked=true;
    }catch{ /* best-effort revoke; local tokens still deleted below */ }
  }
  await prisma.connection.delete({where:{id:conn.id}}); // tokens deleted with row
  return {disconnected:true,revoked};
}
// Returns a valid access token, refreshing (and re-encrypting) if expiring.
// On refresh failure marks connection EXPIRED with a user-readable error.
export async function getValidAccessToken(workspaceId:string, provider:Provider): Promise<string> {
  const conn=await prisma.connection.findUnique({where:{workspaceId_provider:{workspaceId,provider}}});
  if(!conn||conn.status==="DISCONNECTED") throw new Error(`${provider} not connected`);
  if(conn.isMock) throw new Error(`${provider} is a mock connection`);
  if(conn.accessTokenEnc&&conn.tokenExpiresAt&&conn.tokenExpiresAt.getTime()>Date.now()+60_000)
    return decryptToken(conn.accessTokenEnc);
  if(!conn.refreshTokenEnc) throw new Error(`${provider} connection expired; reconnect`);
  try{
    const rt=decryptToken(conn.refreshTokenEnc);
    const t=provider==="GOOGLE"?await refreshGoogleToken(rt)
      :await refreshZohoToken(rt,conn.zohoAccountsServer||"https://accounts.zoho.com");
    await saveConnection(workspaceId,provider,t,conn.accountLabel??undefined);
    return t.accessToken;
  }catch(e){
    await prisma.connection.update({where:{id:conn.id},data:{status:"EXPIRED",
      lastError:"Access expired or was revoked. Please reconnect."}});
    throw e;
  }
}
