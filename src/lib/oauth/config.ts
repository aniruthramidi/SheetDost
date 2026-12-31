// OAuth configuration. Docs checked 2026-12-31:
// Google scopes: https://developers.google.com/workspace/sheets/api/scopes
//   drive.file = Recommended, non-sensitive, only files user opens with app
//   (via Google Picker, Phase 3). spreadsheets.readonly/drive.readonly are
//   sensitive/restricted and see ALL sheets/files — wider than beta needs.
//   values.get accepts drive.file, so drive.file alone is narrowest that works.
// Google web-server flow: https://developers.google.com/identity/protocols/oauth2/web-server
// Zoho scopes: https://www.zoho.com/crm/developer/docs/api/v8/scopes.html
//   Separate per-module scopes; we request contacts+leads CREATE/UPDATE/READ
//   only (no DELETE — sync never deletes) + settings fields/modules READ for
//   mapping UI. Not ZohoCRM.modules.ALL.
// Zoho tokens/DCs: https://www.zoho.com/crm/developer/docs/api/v7/access-refresh.html
export const GOOGLE_SCOPES = ["https://www.googleapis.com/auth/drive.file"];
export const ZOHO_SCOPES = [
  "ZohoCRM.modules.contacts.CREATE","ZohoCRM.modules.contacts.UPDATE","ZohoCRM.modules.contacts.READ",
  "ZohoCRM.modules.leads.CREATE","ZohoCRM.modules.leads.UPDATE","ZohoCRM.modules.leads.READ",
  "ZohoCRM.settings.fields.READ","ZohoCRM.settings.modules.READ",
];
export type Provider = "GOOGLE" | "ZOHO";
export function appUrl() { return (process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/$/,""); }
export function redirectUri(p: Provider) { return `${appUrl()}/api/connections/${p.toLowerCase()}/callback`; }
export function googleCreds() { const id=process.env.GOOGLE_CLIENT_ID, secret=process.env.GOOGLE_CLIENT_SECRET; return id&&secret?{id,secret}:null; }
export function zohoCreds() { const id=process.env.ZOHO_CLIENT_ID, secret=process.env.ZOHO_CLIENT_SECRET; return id&&secret?{id,secret}:null; }
export function isMockMode(p: Provider) { return p==="GOOGLE" ? !googleCreds() : !zohoCreds(); }
