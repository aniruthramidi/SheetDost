// Deep health check with injectable probes (unit-tested). Component status
// only in the response; error details stay in server logs.
export type Probe = () => Promise<unknown>;
export async function checkHealth(probes: Record<string, Probe>, timeoutMs = 2000) {
  const components: Record<string, "ok" | "error"> = {};
  await Promise.all(Object.entries(probes).map(async ([name, probe]) => {
    try {
      await Promise.race([probe(), new Promise((_, rej) =>
        setTimeout(() => rej(new Error("timeout")), timeoutMs))]);
      components[name] = "ok";
    } catch { components[name] = "error"; }
  }));
  const ok = Object.values(components).every((v) => v === "ok");
  return { status: ok ? "ok" as const : "degraded" as const, components,
    uptimeSeconds: Math.round(process.uptime()), ts: new Date().toISOString() };
}
