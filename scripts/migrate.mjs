// Run migrations against Neon's direct endpoint (pooler can't do DDL well /
// may be asleep). Derive direct host from DATABASE_URL, retry while Neon wakes.
import { spawnSync } from "node:child_process";
const raw = process.env.DATABASE_URL;
if (!raw) { console.log("No DATABASE_URL, skipping migrations"); process.exit(0); }
let url;
try { url = new URL(raw); } catch { console.error("Bad DATABASE_URL"); process.exit(1); }
if (url.hostname.includes("-pooler.")) url.hostname = url.hostname.replace("-pooler.", ".");
url.searchParams.delete("channel_binding");
if (!url.searchParams.has("connect_timeout")) url.searchParams.set("connect_timeout", "30");
const env = { ...process.env, DATABASE_URL: url.toString() };
for (let attempt = 1; attempt <= 4; attempt++) {
  console.log(`prisma migrate deploy (attempt ${attempt}, host ${url.hostname})`);
  const r = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", env });
  if (r.status === 0) process.exit(0);
  if (attempt < 4) spawnSync("sleep", ["10"]);
}
process.exit(1);
