// Migrations via Neon direct endpoint; wake compute over HTTPS first
// (TCP connect can fail while Neon is suspended), retry while it wakes.
import { spawnSync } from "node:child_process";
const raw = process.env.DATABASE_URL;
if (!raw) { console.log("No DATABASE_URL, skipping migrations"); process.exit(0); }
let url;
try { url = new URL(raw); } catch { console.error("Bad DATABASE_URL"); process.exit(1); }
const pooledHost = url.hostname;
if (url.hostname.includes("-pooler.")) url.hostname = url.hostname.replace("-pooler.", ".");
url.searchParams.delete("channel_binding");
if (!url.searchParams.has("connect_timeout")) url.searchParams.set("connect_timeout", "30");
async function wake() {
  for (const host of [url.hostname, pooledHost]) {
    try {
      const r = await fetch(`https://${host}/sql`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Neon-Connection-String": raw },
        body: JSON.stringify({ query: "select 1 as ok" }),
      });
      console.log(`wake ${host}: HTTP ${r.status}`);
      if (r.ok) return true;
    } catch (e) { console.log(`wake ${host} failed: ${e.message}`); }
  }
  return false;
}
const env = { ...process.env, DATABASE_URL: url.toString() };
for (let attempt = 1; attempt <= 5; attempt++) {
  await wake();
  console.log(`prisma migrate deploy (attempt ${attempt}, host ${url.hostname})`);
  const r = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", env });
  if (r.status === 0) process.exit(0);
  if (attempt < 5) spawnSync("sleep", ["15"]);
}
process.exit(1);
