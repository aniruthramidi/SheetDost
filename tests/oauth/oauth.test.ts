import { describe,it,expect,beforeAll,vi } from "vitest";
beforeAll(()=>{ process.env.BETTER_AUTH_SECRET="test-secret"; process.env.BETTER_AUTH_URL="http://localhost:3000";
  process.env.GOOGLE_CLIENT_ID="gid"; process.env.GOOGLE_CLIENT_SECRET="gsecret";
  process.env.ZOHO_CLIENT_ID="zid"; process.env.ZOHO_CLIENT_SECRET="zsecret"; });
import { signState,verifyState } from "@/lib/oauth/state";
import { googleAuthUrl,refreshGoogleToken,revokeGoogleToken } from "@/lib/oauth/google";
import { zohoAuthUrl,validateAccountsServer,validateApiDomain,exchangeZohoCode,refreshZohoToken,zohoApiUrl } from "@/lib/oauth/zoho";
import { GOOGLE_SCOPES,ZOHO_SCOPES,isMockMode } from "@/lib/oauth/config";
const jsonFetch=(body:unknown,ok=true)=>vi.fn(async()=>({ok,status:ok?200:400,json:async()=>body})) as unknown as typeof fetch;
describe("oauth state CSRF",()=>{
  it("round-trips and binds user/workspace/provider",()=>{
    const s=signState({userId:"u1",workspaceId:"w1",provider:"GOOGLE"});
    expect(verifyState(s)).toMatchObject({userId:"u1",workspaceId:"w1",provider:"GOOGLE"});});
  it("rejects tampered and expired state",()=>{
    const s=signState({userId:"u1",workspaceId:"w1",provider:"GOOGLE"});
    expect(()=>verifyState(s.slice(0,-2)+"zz")).toThrow();
    expect(()=>verifyState(signState({userId:"u",workspaceId:"w",provider:"ZOHO"},0))).toThrow(/expired/);
    expect(()=>verifyState(null)).toThrow();});
});
describe("google oauth",()=>{
  it("narrowest scope drive.file only, offline+consent",()=>{
    expect(GOOGLE_SCOPES).toEqual(["https://www.googleapis.com/auth/drive.file"]);
    const u=new URL(googleAuthUrl("st"));
    expect(u.origin+u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("prompt")).toBe("consent");
    expect(u.searchParams.get("redirect_uri")).toContain("/api/connections/google/callback");});
  it("refresh exchanges refresh_token at token endpoint (mock fetch)",async()=>{
    const f=jsonFetch({access_token:"at",expires_in:3600,scope:GOOGLE_SCOPES[0]});
    const t=await refreshGoogleToken("rt",f); expect(t.accessToken).toBe("at");
    const [url,init]=(f as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(String(init.body)).toContain("grant_type=refresh_token");});
  it("refresh failure surfaces error, revoke posts token",async()=>{
    await expect(refreshGoogleToken("rt",jsonFetch({error:"invalid_grant"},false))).rejects.toThrow(/invalid_grant/);
    const f=jsonFetch({}); await revokeGoogleToken("rt",f);
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe("https://oauth2.googleapis.com/revoke");});
});
describe("zoho oauth + regional DCs",()=>{
  it("scopes: contacts/leads no DELETE, no modules.ALL",()=>{
    expect(ZOHO_SCOPES.join()).not.toContain("DELETE"); expect(ZOHO_SCOPES).not.toContain("ZohoCRM.modules.ALL");
    expect(ZOHO_SCOPES).toContain("ZohoCRM.modules.leads.CREATE");});
  it("auth url uses regional accounts server",()=>{
    expect(zohoAuthUrl("st","in")).toContain("https://accounts.zoho.in/oauth/v2/auth");
    expect(zohoAuthUrl("st","eu")).toContain("https://accounts.zoho.eu/oauth/v2/auth");});
  it("validates accounts-server allowlist (SSRF guard)",()=>{
    expect(validateAccountsServer("https://accounts.zoho.in")).toBe("https://accounts.zoho.in");
    expect(validateAccountsServer(null,"eu")).toBe("https://accounts.zoho.eu");
    expect(()=>validateAccountsServer("https://evil.example.com")).toThrow(/Untrusted/);});
  it("exchange stores api_domain; refresh uses same DC",async()=>{
    const f=jsonFetch({access_token:"at",refresh_token:"rt",expires_in:3600,api_domain:"https://www.zohoapis.in"});
    const t=await exchangeZohoCode("code","https://accounts.zoho.in",f);
    expect(t.apiDomain).toBe("https://www.zohoapis.in"); expect(t.accountsServer).toBe("https://accounts.zoho.in");
    expect(zohoApiUrl(t.apiDomain,"Leads")).toBe("https://www.zohoapis.in/crm/v8/Leads");
    const f2=jsonFetch({access_token:"at2",expires_in:3600,api_domain:"https://www.zohoapis.in"});
    await refreshZohoToken("rt","https://accounts.zoho.in",f2);
    expect((f2 as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe("https://accounts.zoho.in/oauth/v2/token");});
  it("rejects untrusted api_domain",()=>{
    expect(()=>validateApiDomain("https://evil.example.com")).toThrow();
    expect(validateApiDomain("https://www.zohoapis.eu")).toBe("https://www.zohoapis.eu");});
  it("mock mode when credentials absent",()=>{
    const id=process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_ID;
    expect(isMockMode("GOOGLE")).toBe(true); process.env.GOOGLE_CLIENT_ID=id;
    expect(isMockMode("GOOGLE")).toBe(false);});
});
