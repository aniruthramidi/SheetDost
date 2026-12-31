import { describe, it, expect } from "vitest";
import { validateEmail } from "@/lib/auth/email-validation";
import { domainAcceptsMail, type DnsResolver } from "@/lib/auth/email-dns";

describe("validateEmail format", () => {
  it("accepts real addresses, normalizes domain case/space", () => {
    expect(validateEmail("  Aniruth.Reddy+1@Gmail.COM ")).toEqual({ ok: true, email: "Aniruth.Reddy+1@gmail.com" });
    expect(validateEmail("ops@bookmywarehouse.in").ok).toBe(true);
    expect(validateEmail("a@sub.company.co.in").ok).toBe(true);
  });
  it("rejects malformed addresses", () => {
    for (const bad of ["", "plainaddress", "a@b", "a@.com", "a@com.", "@gmail.com",
      "a b@gmail.com", "a@@gmail.com", ".a@gmail.com", "a.@gmail.com", "a@gmail..com",
      "a@-gmail.com", "a@gmail-.com", "a@gmail.c", "a@gmail.123", "a@1.2.3.4", "a@x.com"])
      expect(validateEmail(bad).ok, bad).toBe(false);
  });
  it("rejects reserved/fake domains and TLDs", () => {
    for (const bad of ["me@example.com", "me@test.com", "me@fake.com", "me@yourdomain.com",
      "me@anything.test", "me@anything.invalid", "me@anything.local", "me@sub.example.com"])
      expect(validateEmail(bad).ok, bad).toBe(false);
  });
  it("rejects disposable domains incl. subdomains", () => {
    for (const bad of ["me@mailinator.com", "me@x.mailinator.com", "me@tempmail.com", "me@yopmail.com"])
      expect(validateEmail(bad).ok, bad).toBe(false);
  });
});

const err = (code: string) => Object.assign(new Error(code), { code });
const resolver = (over: Partial<DnsResolver>): DnsResolver => ({
  resolveMx: async () => { throw err("ENOTFOUND"); },
  resolve4: async () => { throw err("ENOTFOUND"); },
  resolve6: async () => { throw err("ENOTFOUND"); },
  ...over,
});

describe("domainAcceptsMail (DNS MX check)", () => {
  it("accepts domain with MX records", async () => {
    const r = resolver({ resolveMx: async () => [{ exchange: "mx.gmail.com", priority: 5 }] });
    expect(await domainAcceptsMail("gmail.com", r)).toBe(true);
  });
  it("rejects unregistered domain (no MX, no A/AAAA)", async () => {
    expect(await domainAcceptsMail("made-up-domain-xyz123.com", resolver({}))).toBe(false);
  });
  it("rejects null-MX domain that accepts no mail", async () => {
    const r = resolver({ resolveMx: async () => [{ exchange: ".", priority: 0 }] });
    expect(await domainAcceptsMail("nomail.example.org", r)).toBe(false);
  });
  it("accepts implicit-MX domain with only an A record", async () => {
    const r = resolver({ resolve4: async () => ["203.0.113.10"] });
    expect(await domainAcceptsMail("smallbiz.in", r)).toBe(true);
  });
  it("fails open when native DNS and DoH are both unreachable", async () => {
    const r = resolver({ resolveMx: async () => { throw err("EREFUSED"); } });
    expect(await domainAcceptsMail("unreachable-check.com", r, async () => null)).toBe(true);
  });
  it("uses DoH fallback: NXDOMAIN rejected, MX accepted", async () => {
    const r = resolver({ resolveMx: async () => { throw err("EREFUSED"); } });
    const nx = async () => ({ status: 3, answers: [] });
    expect(await domainAcceptsMail("not-registered-xyz.com", r, nx)).toBe(false);
    const mx = async () => ({ status: 0, answers: ["5 mx.real-domain.com."] });
    expect(await domainAcceptsMail("real-domain.com", r, mx)).toBe(true);
  });
});
