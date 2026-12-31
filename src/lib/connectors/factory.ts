import { prisma } from "../platform/db";
import { getValidAccessToken } from "./connections";
import { createMockGoogle, createMockZoho } from "./mock";
import { GoogleSheetsConnector } from "./google-sheets";
import { ZohoCrmConnector } from "./zoho-crm";
// Picks real vs mock connector per workspace connection. Mock only when the
// connection itself is a labeled mock (no credentials configured).
export async function sourceConnector(workspaceId: string) {
  const conn = await prisma.connection.findUnique({
    where: { workspaceId_provider: { workspaceId, provider: "GOOGLE" } } });
  if (!conn) throw new Error("Google Sheets not connected");
  if (conn.isMock) return createMockGoogle();
  return new GoogleSheetsConnector(() => getValidAccessToken(workspaceId, "GOOGLE"));
}
export async function destConnector(workspaceId: string) {
  const conn = await prisma.connection.findUnique({
    where: { workspaceId_provider: { workspaceId, provider: "ZOHO" } } });
  if (!conn) throw new Error("Zoho CRM not connected");
  if (conn.isMock) return createMockZoho();
  if (!conn.zohoDomain) throw new Error("Zoho connection missing api_domain; reconnect");
  return new ZohoCrmConnector(conn.zohoDomain,
    () => getValidAccessToken(workspaceId, "ZOHO"));
}
