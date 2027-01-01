import nodemailer from "nodemailer";
import { log } from "../platform/logger";
// OTP mail: sender is OTP_FROM (falls back SMTP_FROM). SMTP creds via env;
// user supplies the mailbox app password securely later (never in chat).
// Without SMTP, dev-only log fallback so local flow can be tested.
export function otpFrom(env: Partial<NodeJS.ProcessEnv> = process.env): string {
  return (env.OTP_FROM || env.SMTP_FROM || "samudramlothuentha@gmail.com").trim();
}
// Google shows app passwords in spaced groups ("abcd efgh ijkl mnop");
// pasted verbatim they fail SMTP AUTH with 535 BadCredentials. Strip all
// whitespace from the password and trim user/host so either paste works.
export function smtpConfig(env: Partial<NodeJS.ProcessEnv> = process.env) {
  return {
    host: env.SMTP_HOST?.trim(),
    port: Number(env.SMTP_PORT ?? 587),
    secure: env.SMTP_SECURE === "true",
    user: env.SMTP_USER?.trim().toLowerCase(),
    pass: env.SMTP_PASS?.replace(/\s+/g, ""),
  };
}
export function otpMailConfigured(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}
export function buildOtpEmail(otp: string) {
  return {
    subject: `${otp} is your SheetDost sign-in code`,
    text: [`Your SheetDost sign-in code is: ${otp}`, ``,
      `It expires in 10 minutes. If you didn't request it, ignore this email.`,
      `— SheetDost`].join("\n"),
    html: `<div style="font-family:sans-serif"><p>Your SheetDost sign-in code:</p>` +
      `<p style="font-size:32px;font-weight:700;letter-spacing:8px">${otp}</p>` +
      `<p>Expires in 10 minutes. If you didn't request it, ignore this email.</p></div>`,
  };
}
export async function sendOtpEmail(email: string, otp: string,
  transport?: { sendMail: (m: object) => Promise<unknown> }): Promise<{ sent: boolean; mock: boolean }> {
  const mail = { from: otpFrom(), to: email, ...buildOtpEmail(otp) };
  if (transport) { await transport.sendMail(mail); return { sent: true, mock: false }; }
  if (!otpMailConfigured()) {
    if (process.env.NODE_ENV === "production")
      throw new Error("OTP email is not configured (SMTP_HOST/SMTP_USER/SMTP_PASS)");
    log("info", "otp dev log transport", { to: email, otp });
    return { sent: false, mock: true };
  }
  const cfg = smtpConfig();
  const t = nodemailer.createTransport({ host: cfg.host, port: cfg.port,
    secure: cfg.secure, auth: { user: cfg.user, pass: cfg.pass } });
  try { await t.sendMail(mail); }
  catch (e) {
    // Never log the code or password; surface the SMTP reason (e.g. 535).
    log("error", "otp email failed", { to: email, error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
  return { sent: true, mock: false };
}

// Preflight used by the auth route: Better Auth sends OTP mail as a
// background task and reports success even when SMTP auth fails, so the
// route verifies credentials first and returns a real error instead.
export async function verifyOtpMail(): Promise<void> {
  if (!otpMailConfigured()) {
    if (process.env.NODE_ENV === "production")
      throw new Error("OTP email is not configured (SMTP_HOST/SMTP_USER/SMTP_PASS)");
    return;
  }
  const cfg = smtpConfig();
  const t = nodemailer.createTransport({ host: cfg.host, port: cfg.port,
    secure: cfg.secure, auth: { user: cfg.user, pass: cfg.pass } });
  await t.verify();
}
