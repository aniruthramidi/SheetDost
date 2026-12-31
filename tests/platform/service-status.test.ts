import { describe, it, expect } from "vitest";
import { isDatabaseConfigured } from "@/lib/platform/service-status";
describe("isDatabaseConfigured", () => {
  it("missing or blank url is demo mode", () => {
    expect(isDatabaseConfigured(undefined, "production")).toBe(false);
    expect(isDatabaseConfigured("", "production")).toBe(false);
    expect(isDatabaseConfigured("not a url", "production")).toBe(false);
  });
  it("localhost in production is demo mode, locally it is fine", () => {
    const u = "postgresql://u:p@localhost:5432/sheetdost";
    expect(isDatabaseConfigured(u, "production")).toBe(false);
    expect(isDatabaseConfigured(u, "development")).toBe(true);
  });
  it("hosted database counts as configured", () => {
    expect(isDatabaseConfigured("postgresql://u:p@ep-x.aws.neon.tech/db", "production")).toBe(true);
  });
});
