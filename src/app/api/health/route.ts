import { NextResponse } from "next/server";
import IORedis from "ioredis";
import { prisma } from "@/lib/platform/db";
import { checkHealth } from "@/lib/platform/health";
export const dynamic = "force-dynamic";
// GET /api/health — deep check (DB + Redis). 200 ok, 503 degraded.
// Point uptime monitoring here; response contains no secrets or user data.
export async function GET() {
  const health = await checkHealth({
    database: () => prisma.$queryRaw`SELECT 1`,
    redis: async () => {
      const r = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379",
        { maxRetriesPerRequest: 1, connectTimeout: 1500, lazyConnect: true });
      try { await r.connect(); await r.ping(); } finally { r.disconnect(); }
    },
  });
  return NextResponse.json(health, { status: health.status === "ok" ? 200 : 503 });
}
