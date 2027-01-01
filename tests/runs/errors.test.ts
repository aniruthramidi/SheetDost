import { describe, it, expect } from "vitest";
import { plainError } from "@/lib/runs/errors";

describe("plainError branches", () => {
  it("empty/missing raw error gets the generic message", () => {
    expect(plainError()).toContain("Something went wrong");
    expect(plainError(null)).toContain("Something went wrong");
    expect(plainError("")).toContain("Something went wrong");
  });
  it("maps row-level validation errors", () => {
    expect(plainError("Last_Name is required")).toContain("required Zoho field");
    expect(plainError("Phone is not a valid phone number")).toContain("phone number");
    expect(plainError("Duplicate unique key: a@b.com")).toContain("same unique key");
  });
  it("maps infrastructure/setup errors", () => {
    expect(plainError("Queue unavailable")).toContain("background worker unavailable");
    expect(plainError("connect ECONNREFUSED redis")).toContain("background worker unavailable");
    expect(plainError("Zoho returned no result for row")).toContain("did not confirm");
    expect(plainError("Pick a spreadsheet tab")).toContain("not fully set up");
    expect(plainError("Email must be mapped")).toContain("not fully set up");
    expect(plainError("503 Service Unavailable")).toContain("temporary problem");
    expect(plainError("403 Forbidden")).toContain("Reconnect");
  });
  it("status digits inside longer numbers are not misclassified", () => {
    // 14013 contains "401", 14290 contains "429", 1500 contains "500":
    // none of these are HTTP statuses, so no reconnect/slow-down advice.
    expect(plainError("Zoho error 14013")).not.toContain("Reconnect");
    expect(plainError("Zoho error 14290")).not.toContain("slow down");
    expect(plainError("Failed at row 1500")).not.toContain("temporary problem");
  });
  it("unknown errors fall back without echoing raw text", () => {
    const out = plainError("weird failure for secret.customer@example.com");
    expect(out).toContain("could not be synced");
    expect(out).not.toContain("secret.customer");
  });
});
