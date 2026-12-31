// Demo / no-database detection. On the public deploy there may be no real
// Postgres yet; auth and dashboard must say so plainly instead of 500ing.
// Pure logic, unit-tested.
export function isDatabaseConfigured(
  url: string | undefined = process.env.DATABASE_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  if (!url || !url.trim()) return false;
  let host: string;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return false; }
  if (!host || host.includes("example") || host === "changeme") return false;
  // A localhost database cannot exist on a hosted production deploy.
  if (nodeEnv === "production" && (host === "localhost" || host === "127.0.0.1" || host === "::1"))
    return false;
  return true;
}
export const DEMO_MODE_MESSAGE =
  "SheetDost is in demo mode right now — accounts aren't open yet because the database isn't connected. Try the interactive demo to see exactly how onboarding and your first sync will feel.";
