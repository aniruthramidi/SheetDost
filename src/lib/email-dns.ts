import { promises as dns } from "node:dns";

// Server-only: verify the email domain is registered and can receive mail.
// A domain with no MX and no A/AAAA record cannot receive email, so signup
// with it is rejected. DNS infrastructure failures (timeout/offline) fail
// OPEN so legitimate users are never blocked by our network. Set
// EMAIL_DNS_CHECK=false to disable (e.g. fully offline local dev).

export type DnsResolver = {
  resolveMx: (domain: string) => Promise<unknown[]>;
  resolve4: (domain: string) => Promise<string[]>;
  resolve6: (domain: string) => Promise<string[]>;
};

const defaultResolver: DnsResolver = {
  resolveMx: (d) => dns.resolveMx(d),
  resolve4: (d) => dns.resolve4(d),
  resolve6: (d) => dns.resolve6(d),
};

const cache = new Map<string, { ok: boolean; at: number }>();
const CACHE_MS = 10 * 60_000;
const TIMEOUT_MS = 3_000;

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(Object.assign(new Error("dns timeout"), { code: "ETIMEOUT" })), TIMEOUT_MS)),
  ]);
}

const NOT_FOUND = new Set(["ENOTFOUND", "ENODATA", "NXDOMAIN"]);

// DNS-over-HTTPS fallback for hosts where native DNS is blocked/refused
// (some sandboxes and locked-down networks). Only the domain is sent.
// Returns null when DoH itself is unreachable (caller fails open).
export type DohFetcher = (domain: string, type: "MX" | "A") =>
  Promise<{ status: number; answers: string[] } | null>;

const defaultDoh: DohFetcher = async (domain, type) => {
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`,
      { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const j = await res.json() as { Status: number; Answer?: { data: string }[] };
    return { status: j.Status, answers: (j.Answer ?? []).map((a) => a.data) };
  } catch { return null; }
};

async function dohAcceptsMail(domain: string, doh: DohFetcher): Promise<boolean | null> {
  const mx = await doh(domain, "MX");
  if (!mx) return null;
  if (mx.status === 3) return false; // NXDOMAIN: domain not registered
  if (mx.answers.some((a) => !/^\d+ \.$/.test(a.trim()))) return true;
  if (mx.answers.length > 0) return false; // null MX: accepts no mail
  const a = await doh(domain, "A");
  if (!a) return null;
  if (a.status === 3) return false;
  return a.answers.length > 0;
}

export async function domainAcceptsMail(
  domain: string,
  resolver: DnsResolver = defaultResolver,
  doh: DohFetcher = defaultDoh,
): Promise<boolean> {
  if (process.env.EMAIL_DNS_CHECK === "false") return true;
  const hit = cache.get(domain);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.ok;

  let ok: boolean;
  try {
    const mx = await withTimeout(resolver.resolveMx(domain));
    // A null MX record (exchange "." / empty) means "accepts no mail" (RFC 7505).
    ok = mx.length > 0 && mx.some((r) => {
      const ex = (r as { exchange?: string }).exchange;
      return !!ex && ex !== ".";
    });
    if (!ok && mx.length === 0) throw Object.assign(new Error("no mx"), { code: "ENODATA" });
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    if (!NOT_FOUND.has(code)) {
      // Native DNS infra problem: try DoH before failing open.
      const viaDoh = await dohAcceptsMail(domain, doh);
      if (viaDoh === null) return true; // both unreachable: fail open, don't cache
      cache.set(domain, { ok: viaDoh, at: Date.now() });
      return viaDoh;
    }
    // No MX: RFC 5321 implicit MX — an A/AAAA record can still receive mail.
    try {
      const [a, aaaa] = await Promise.allSettled([
        withTimeout(resolver.resolve4(domain)),
        withTimeout(resolver.resolve6(domain)),
      ]);
      ok = (a.status === "fulfilled" && a.value.length > 0)
        || (aaaa.status === "fulfilled" && aaaa.value.length > 0);
      // If both lookups failed for infra reasons (not NXDOMAIN), fail open.
      const infraFail = [a, aaaa].some(
        (r) => r.status === "rejected" && !NOT_FOUND.has((r.reason as { code?: string }).code ?? ""));
      if (!ok && infraFail) return true;
    } catch {
      return true;
    }
  }
  cache.set(domain, { ok, at: Date.now() });
  return ok;
}

export async function validateEmailWithDns(
  email: string,
  resolver?: DnsResolver,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const domain = email.split("@")[1] ?? "";
  if (await domainAcceptsMail(domain, resolver)) return { ok: true };
  return {
    ok: false,
    error: `The domain ${domain} doesn't appear to be registered or can't receive email. Use your real email address.`,
  };
}
