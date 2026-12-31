import { createHmac, randomBytes, timingSafeEqual } from "crypto";
// Signed, expiring OAuth state = CSRF protection + binds callback to
// user+workspace+provider. Secret from env only.
export interface OAuthState { userId:string; workspaceId:string; provider:string; nonce:string; exp:number }
function secret(){ const s=process.env.OAUTH_STATE_SECRET||process.env.BETTER_AUTH_SECRET; if(!s) throw new Error("OAUTH_STATE_SECRET/BETTER_AUTH_SECRET not set"); return s; }
export function signState(p: Omit<OAuthState,"nonce"|"exp">, now=Date.now()): string {
  const payload: OAuthState={...p,nonce:randomBytes(16).toString("hex"),exp:now+10*60_000};
  const body=Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig=createHmac("sha256",secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}
export function verifyState(state:string|null, now=Date.now()): OAuthState {
  if(!state) throw new Error("missing state");
  const [body,sig]=state.split("."); if(!body||!sig) throw new Error("invalid state");
  const expected=createHmac("sha256",secret()).update(body).digest("base64url");
  const a=Buffer.from(sig), b=Buffer.from(expected);
  if(a.length!==b.length||!timingSafeEqual(a,b)) throw new Error("invalid state signature");
  const payload=JSON.parse(Buffer.from(body,"base64url").toString()) as OAuthState;
  if(payload.exp<now) throw new Error("state expired");
  return payload;
}
