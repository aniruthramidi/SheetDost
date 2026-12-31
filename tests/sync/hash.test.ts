import { describe, it, expect } from "vitest";
import { rowHash, decideRow, normalizeRow } from "@/lib/sync/hash";
describe("row hashing / idempotency", () => {
  it("key order and whitespace do not change hash", () => {
    expect(rowHash({ Email: " a@b.com ", Name: "Asha" })).toBe(rowHash({ Name: "Asha", Email: "a@b.com" }));
  });
  it("blank cells are excluded (never overwrite)", () => {
    expect(normalizeRow({ Email: "a@b.com", Phone: "  " })).toEqual({ Email: "a@b.com" });
  });
  it("decides create / unchanged / update / invalid", () => {
    const row = { Email: "a@b.com", Name: "Asha" };
    expect(decideRow(row, "Email", undefined).decision).toBe("create");
    const link = { destRecordId: "z1", rowHash: rowHash(row) };
    expect(decideRow(row, "Email", link).decision).toBe("unchanged");
    expect(decideRow({ ...row, Name: "Asha R" }, "Email", link).decision).toBe("update");
    expect(decideRow({ Name: "No email" }, "Email", undefined).decision).toBe("invalid");
  });
});
