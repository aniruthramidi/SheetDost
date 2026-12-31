// Migrations on Vercel build.
// Neon direct host is unreachable from Vercel build (P1001), pooled host
// works, so migrate through the pooler first (pgbouncer=true tells Prisma
// not to use prepared statements / advisory-lock session features that
// transaction pooling breaks), then fall back to the direct host.
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function buildMigrateUrls(raw) {
  const pooled = new URL(raw);
  // Prisma's engine does not understand libpq channel_binding.
  pooled.searchParams.delete("channel_binding");
  if (!pooled.searchParams.has("sslmode")) pooled.searchParams.set("sslmode", "require");
  if (!pooled.searchParams.has("connect_timeout")) pooled.searchParams.set("connect_timeout", "30");
  pooled.searchParams.set("pgbouncer", "true");
  pooled.searchParams.set("connection_limit", "1");

  const direct = new URL(pooled.toString());
  direct.searchParams.delete("pgbouncer");
  direct.searchParams.delete("connection_limit");
  if (direct.hostname.includes("-pooler.")) {
    direct.hostname = direct.hostname.replace("-pooler.", ".");
  }
  return { pooled: pooled.toString(), direct: direct.toString(), pooledHost: pooled.hostname };
}

async function wake(raw, hosts) {
  for (const host of hosts) {
    try {
      const r = await fetch(`https://${host}/sql`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Neon-Connection-String": raw },
        body: JSON.stringify({ query: "select 1 as ok" }),
      });
      const body = (await r.text()).slice(0, 200);
      console.log(`wake ${host}: HTTP ${r.status} ${r.ok ? "" : body}`);
      if (r.ok) return true;
    } catch (e) {
      console.log(`wake ${host} failed: ${e.message}`);
    }
  }
  return false;
}

async function main() {
  const raw = process.env.DATABASE_URL;
  if (!raw) { console.log("No DATABASE_URL, skipping migrations"); return; }
  let urls;
  try { urls = buildMigrateUrls(raw); } catch { console.error("Bad DATABASE_URL"); process.exit(1); }

  const attempts = [
    { label: "pooled", url: urls.pooled },
    { label: "pooled", url: urls.pooled },
    { label: "pooled", url: urls.pooled },
    { label: "direct", url: urls.direct },
    { label: "direct", url: urls.direct },
  ];
  for (let i = 0; i < attempts.length; i++) {
    await wake(raw, [new URL(urls.direct).hostname, urls.pooledHost]);
    const { label, url } = attempts[i];
    console.log(`prisma migrate deploy (attempt ${i + 1}, ${label}, host ${new URL(url).hostname})`);
    const r = spawnSync("npx", ["prisma", "migrate", "deploy"], {
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: url },
    });
    if (r.status === 0) return;
    if (i < attempts.length - 1) spawnSync("sleep", ["15"]);
  }
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
