import { describe, expect, it } from "vitest";
// @ts-expect-error plain mjs script
import { buildMigrateUrls } from "../../scripts/migrate.mjs";

describe("buildMigrateUrls", () => {
  it("migrates via pooled host with pgbouncer params, direct as fallback", () => {
    const u = buildMigrateUrls(
      "postgresql://u:p@ep-x-pooler.c-10.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
    );
    expect(u.pooled).toContain("ep-x-pooler.");
    expect(u.pooled).toContain("pgbouncer=true");
    expect(u.pooled).toContain("connection_limit=1");
    expect(u.pooled).not.toContain("channel_binding");
    expect(u.direct).toContain("ep-x.c-10");
    expect(u.direct).not.toContain("pgbouncer");
  });
});
