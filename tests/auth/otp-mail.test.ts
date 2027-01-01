import { describe, expect, it, vi } from "vitest";
import { buildOtpEmail, otpFrom, otpMailConfigured, sendOtpEmail, smtpConfig } from "../../src/lib/auth/otp-mail";
describe("otp mail", () => {
  it("sender defaults to configured mailbox, OTP_FROM wins", () => {
    expect(otpFrom({})).toBe("samudramlothuentha@gmail.com");
    expect(otpFrom({ OTP_FROM: "a@b.com" })).toBe("a@b.com");
  });
  it("email contains code and expiry", () => {
    const m = buildOtpEmail("123456");
    expect(m.subject).toContain("123456"); expect(m.text).toContain("10 minutes");
  });
  it("configured only with full SMTP", () => {
    expect(otpMailConfigured({ SMTP_HOST: "h" })).toBe(false);
    expect(otpMailConfigured({ SMTP_HOST: "h", SMTP_USER: "u", SMTP_PASS: "p" })).toBe(true);
  });
  it("strips spaces from app password and trims user/host", () => {
    const c = smtpConfig({ SMTP_HOST: " smtp.gmail.com ", SMTP_USER: " User@Gmail.com ",
      SMTP_PASS: "abcd efgh ijkl mnop" });
    expect(c).toMatchObject({ host: "smtp.gmail.com", user: "user@gmail.com", pass: "abcdefghijklmnop" });
  });
  it("sends via transport from OTP_FROM", async () => {
    const sendMail = vi.fn(async (_m: object) => ({}));
    const r = await sendOtpEmail("user@example.com", "654321", { sendMail });
    expect(r.sent).toBe(true);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: "user@example.com" });
  });
});
