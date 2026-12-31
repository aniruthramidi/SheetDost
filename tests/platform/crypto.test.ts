import { describe, it, expect, beforeAll } from "vitest";
import { randomBytes } from "crypto";
import { encryptToken, decryptToken } from "@/lib/platform/crypto";
beforeAll(() => { process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64"); });
describe("token encryption", () => {
  it("round-trips", () => { expect(decryptToken(encryptToken("ya29.secret-token"))).toBe("ya29.secret-token"); });
  it("ciphertext differs each time (random IV) and hides plaintext", () => {
    const a = encryptToken("same"), b = encryptToken("same");
    expect(a).not.toBe(b); expect(a).not.toContain("same");
  });
  it("rejects tampered ciphertext", () => {
    const enc = encryptToken("x"); const bad = enc.slice(0, -2) + "zz";
    expect(() => decryptToken(bad)).toThrow();
  });
});
