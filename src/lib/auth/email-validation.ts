// Strict email validation shared by signup/login UI and the auth API route.
// Format + fake/disposable domain checks run everywhere; the DNS MX check
// (server-only, see email-dns.ts) verifies the domain actually exists and
// accepts mail, so made-up "@anything.com" addresses are rejected.

export type EmailCheck = { ok: true; email: string } | { ok: false; error: string };

const RESERVED_TLDS = new Set(["test", "invalid", "example", "localhost", "local", "internal", "home", "corp", "lan"]);

// Reserved / obviously-fake domains (RFC 2606 + common placeholders).
const FAKE_DOMAINS = new Set([
  "example.com", "example.net", "example.org", "example.edu",
  "test.com", "test.net", "test.org", "testing.com",
  "fake.com", "fake.net", "fake.org", "fakedomain.com",
  "yourdomain.com", "mydomain.com", "none.com", "noemail.com", "noreply.com", "localhost.com",
  "sample.com", "demo.com", "placeholder.com", "temp.com",
]);

// Well-known disposable / throwaway providers.
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "tempmail.com", "temp-mail.org", "10minutemail.com",
  "guerrillamail.com", "guerrillamail.net", "sharklasers.com", "yopmail.com",
  "throwaway.email", "fakeinbox.com", "getnada.com", "disposablemail.com",
  "maildrop.cc", "trashmail.com", "trashmail.net", "mohmal.com",
  "emailondeck.com", "tempinbox.com", "mintemail.com", "mytemp.email",
  "burnermail.io", "inboxkitten.com", "mailnesia.com", "spamgourmet.com",
  "mailsac.com", "dropmail.me", "tmail.ws", "tmpmail.org", "tmpmail.net",
  "byom.de", "anonbox.net", "incognitomail.org", "safetymail.info",
]);

function isBlockedDomain(domain: string): boolean {
  // Match the domain itself or any subdomain of a blocked domain.
  const labels = domain.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    const suffix = labels.slice(i).join(".");
    if (FAKE_DOMAINS.has(suffix) || DISPOSABLE_DOMAINS.has(suffix)) return true;
  }
  return false;
}

export function validateEmail(raw: unknown): EmailCheck {
  if (typeof raw !== "string" || !raw.trim())
    return { ok: false, error: "Enter your email address." };
  const email = raw.trim();
  if (email.length > 254) return { ok: false, error: "That email address is too long." };
  if (/\s/.test(email)) return { ok: false, error: "Email addresses can't contain spaces." };

  const parts = email.split("@");
  if (parts.length !== 2) return { ok: false, error: "Enter a valid email address, like name@gmail.com." };
  const [local, domainRaw] = parts;
  const domain = domainRaw.toLowerCase();

  if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")
    || !/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local))
    return { ok: false, error: "Enter a valid email address, like name@gmail.com." };

  const labels = domain.split(".");
  if (labels.length < 2)
    return { ok: false, error: "Enter a valid email domain, like gmail.com." };
  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,}$/.test(tld) || RESERVED_TLDS.has(tld))
    return { ok: false, error: "That email domain doesn't look real. Use your actual email address." };
  for (const label of labels) {
    if (!label || label.length > 63 || label.startsWith("-") || label.endsWith("-")
      || !/^[a-z0-9-]+$/.test(label))
      return { ok: false, error: "That email domain doesn't look real. Use your actual email address." };
  }
  // Reject bare IP / all-numeric domains.
  if (labels.every((l) => /^[0-9]+$/.test(l)))
    return { ok: false, error: "That email domain doesn't look real. Use your actual email address." };
  // Second-level label must contain a letter (kills 123.com-style fakes is too
  // strict for real numeric domains, so only block single-char SLDs).
  if (labels[labels.length - 2].length < 2)
    return { ok: false, error: "That email domain doesn't look real. Use your actual email address." };

  if (isBlockedDomain(domain))
    return { ok: false, error: "Please use a real email address you own — temporary or placeholder emails aren't accepted." };

  return { ok: true, email: `${local}@${domain}` };
}
