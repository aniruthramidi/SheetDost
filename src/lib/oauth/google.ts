import { GOOGLE_SCOPES, googleCreds, redirectUri } from "./config";
// Endpoints per https://developers.google.com/identity/protocols/oauth2/web-server
// access_type=offline + prompt=consent => refresh token issued.
export interface TokenSet { accessToken:string; refreshToken?:string; expiresAt:Date; scopes:string[] }
type FetchFn = typeof fetch;
export function googleAuthUrl(state:string): string {
  const c=googleCreds(); if(!c) throw new Error("Google credentials not configured");
  const u=new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id",c.id); u.searchParams.set("redirect_uri",redirectUri("GOOGLE"));
  u.searchParams.set("response_type","code"); u.searchParams.set("scope",GOOGLE_SCOPES.join(" "));
  u.searchParams.set("access_type","offline"); u.searchParams.set("prompt","consent");
  u.searchParams.set("include_granted_scopes","true"); u.searchParams.set("state",state);
  return u.toString();
}
async function tokenRequest(body:Record<string,string>, f:FetchFn): Promise<TokenSet> {
  const res=await f("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(body)});
  const data=await res.json().catch(()=>({})) as Record<string,unknown>;
  if(!res.ok||typeof data.access_token!=="string") throw new Error(`Google token error: ${String(data.error||res.status)}`);
  return { accessToken:data.access_token, refreshToken:typeof data.refresh_token==="string"?data.refresh_token:undefined,
    expiresAt:new Date(Date.now()+Number(data.expires_in||3600)*1000),
    scopes:typeof data.scope==="string"?data.scope.split(" "):GOOGLE_SCOPES };
}
export function exchangeGoogleCode(code:string,f:FetchFn=fetch){
  const c=googleCreds(); if(!c) throw new Error("Google credentials not configured");
  return tokenRequest({code,client_id:c.id,client_secret:c.secret,redirect_uri:redirectUri("GOOGLE"),grant_type:"authorization_code"},f);
}
export function refreshGoogleToken(refreshToken:string,f:FetchFn=fetch){
  const c=googleCreds(); if(!c) throw new Error("Google credentials not configured");
  return tokenRequest({refresh_token:refreshToken,client_id:c.id,client_secret:c.secret,grant_type:"refresh_token"},f);
}
// Revoke: POST https://oauth2.googleapis.com/revoke (token in body)
export async function revokeGoogleToken(token:string,f:FetchFn=fetch){
  const res=await f("https://oauth2.googleapis.com/revoke",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token})});
  if(!res.ok) throw new Error(`Google revoke failed: ${res.status}`);
}
