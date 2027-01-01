import nodemailer from "nodemailer";
import { log } from "../platform/logger";
// OTP mail: sender is OTP_FROM (falls back SMTP_FROM). SMTP creds via env;
// user supplies the mailbox app password securely later (never in chat).
// Without SMTP, dev-only log fallback so local flow can be tested.
export function otpFrom(env: Partial<NodeJS.ProcessEnv> = process.env): string {
  return env.OTP_FROM || env.SMTP_FROM || "samudramlothuentha@gmail.com";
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
  const t = nodemailer.createTransport({ host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587), secure: process.env.SMTP_SECURE === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  await t.sendMail(mail);
  return { sent: true, mock: false };
}
