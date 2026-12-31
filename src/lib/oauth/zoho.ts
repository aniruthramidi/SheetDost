import { ZOHO_SCOPES, zohoCreds, redirectUri } from "./config";
import type { TokenSet } from "./google";
// Regional accounts servers per Zoho docs (access-refresh page). Callback
// returns location + accounts-server; token exchange MUST use that DC, and
// api_domain from token response is stored and used for all CRM API calls.
export const ZOHO_ACCOUNTS: Record<string,string> = {
  us:"https://accounts.zoho.com", eu:"https://accounts.zoho.eu", in:"https://accounts.zoho.in",
  au:"https://accounts.zoho.com.au", cn:"https://accounts.zoho.com.cn", jp:"https://accounts.zoho.jp",
  sa:"https://accounts.zoho.sa", ca:"https://accounts.zohocloud.ca",
};
const ALLOWED=new Set(Object.values(ZOHO_ACCOUNTS));
export function validateAccountsServer(url:string|null|undefined, location?:string|null): string {
  if(url){ const clean=url.replace(/\/$/,""); if(ALLOWED.has(clean)) return clean; throw new Error("Untrusted Zoho accounts-server"); }
  if(location&&ZOHO_ACCOUNTS[location]) return ZOHO_ACCOUNTS[location];
  return process.env.ZOHO_ACCOUNTS_URL && ALLOWED.has(process.env.ZOHO_ACCOUNTS_URL) ? process.env.ZOHO_ACCOUNTS_URL : ZOHO_ACCOUNTS.us;
}
export function validateApiDomain(url:unknown): string {
  if(typeof url!=="string") throw new Error("Zoho response missing api_domain");
  const u=new URL(url);
  if(u.protocol!=="https:"||!/(^|\.)zohoapis\.[a-z.]+$/.test(u.hostname)) throw new Error("Untrusted Zoho api_domain");
  return u.origin;
}
export function zohoAuthUrl(state:string, region="us"): string {
  const c=zohoCreds(); if(!c) throw new Error("Zoho credentials not configured");
  const base=ZOHO_ACCOUNTS[region]||ZOHO_ACCOUNTS.us;
  const u=new URL(`${base}/oauth/v2/auth`);
  u.searchParams.set("scope",ZOHO_SCOPES.join(",")); u.searchParams.set("client_id",c.id);
  u.searchParams.set("response_type","code"); u.searchParams.set("access_type","offline");
  u.searchParams.set("prompt","consent"); u.searchParams.set("redirect_uri",redirectUri("ZOHO"));
  u.searchParams.set("state",state); return u.toString();
}
export interface ZohoTokenSet extends TokenSet { apiDomain:string; accountsServer:string }
type FetchFn=typeof fetch;
async function zohoToken(accountsServer:string, body:Record<string,string>, f:FetchFn): Promise<ZohoTokenSet> {
  const res=await f(`${accountsServer}/oauth/v2/token`,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(body)});
  const data=await res.json().catch(()=>({})) as Record<string,unknown>;
  if(!res.ok||typeof data.access_token!=="string") throw new Error(`Zoho token error: ${String(data.error||res.status)}`);
  return { accessToken:data.access_token, refreshToken:typeof data.refresh_token==="string"?data.refresh_token:undefined,
    expiresAt:new Date(Date.now()+Number(data.expires_in||3600)*1000), scopes:ZOHO_SCOPES,
    apiDomain:validateApiDomain(data.api_domain), accountsServer };
}
export function exchangeZohoCode(code:string, accountsServer:string, f:FetchFn=fetch){
  const c=zohoCreds(); if(!c) throw new Error("Zoho credentials not configured");
  return zohoToken(validateAccountsServer(accountsServer),
    {grant_type:"authorization_code",client_id:c.id,client_secret:c.secret,redirect_uri:redirectUri("ZOHO"),code},f);
}
export function refreshZohoToken(refreshToken:string, accountsServer:string, f:FetchFn=fetch){
  const c=zohoCreds(); if(!c) throw new Error("Zoho credentials not configured");
  return zohoToken(validateAccountsServer(accountsServer),
    {grant_type:"refresh_token",client_id:c.id,client_secret:c.secret,refresh_token:refreshToken},f);
}
// Revoke refresh token: POST {accounts}/oauth/v2/token/revoke, token in body.
export async function revokeZohoToken(token:string, accountsServer:string, f:FetchFn=fetch){
  const res=await f(`${validateAccountsServer(accountsServer)}/oauth/v2/token/revoke`,
    {method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token})});
  if(!res.ok) throw new Error(`Zoho revoke failed: ${res.status}`);
}
export function zohoApiUrl(apiDomain:string, path:string){ return `${validateApiDomain(apiDomain)}/crm/v8/${path.replace(/^\//,"")}`; }
