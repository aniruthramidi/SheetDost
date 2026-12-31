import nodemailer from "nodemailer";
import { log } from "../platform/logger";
// Email alerts on FAILED/PARTIAL runs. SMTP from env; when absent, a labeled
// mock/log transport (no mail leaves the machine). Alert contains counts +
// sync name only — never customer records or row keys.
export interface AlertInput { status: string; syncName: string; workspaceName: string;
  created: number; updated: number; failed: number; total: number; runId: string;
  workspaceId: string; appUrl?: string }
export function shouldAlert(status: string, syncAlerts: boolean, workspaceAlerts: boolean): boolean {
  return (status === "FAILED" || status === "PARTIAL") && syncAlerts && workspaceAlerts;
}
export function alertRecipients(members: { role: string; email: string }[]): string[] {
  return [...new Set(members.filter((m) => m.role === "OWNER" || m.role === "ADMIN")
    .map((m) => m.email).filter(Boolean))];
}
export function buildAlertEmail(a: AlertInput) {
  const outcome = a.status === "FAILED" ? "failed" : "finished with some rows that need attention";
  const link = `${(a.appUrl ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "")}/dashboard/${a.workspaceId}/runs/${a.runId}`;
  return {
    subject: `SheetDost: "${a.syncName}" ${a.status === "FAILED" ? "failed" : "needs attention"}`,
    text: [`Hi,`, ``, `Your sync "${a.syncName}" in workspace "${a.workspaceName}" ${outcome}.`, ``,
      `Rows: ${a.total} total, ${a.created} created, ${a.updated} updated, ${a.failed} failed.`, ``,
      `See what happened and retry the failed rows: ${link}`, ``,
      `Retrying is safe: rows already in Zoho are updated, never duplicated.`, `— SheetDost`].join("\n"),
  };
}
export function smtpConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!(env.SMTP_HOST && env.SMTP_FROM);
}
export async function sendAlert(to: string[], a: AlertInput,
  transport?: { sendMail: (m: object) => Promise<unknown> }): Promise<{ sent: boolean; mock: boolean }> {
  if (!to.length) return { sent: false, mock: !smtpConfigured() };
  const mail = { from: process.env.SMTP_FROM ?? "sheetdost@localhost", to: to.join(", "), ...buildAlertEmail(a) };
  if (transport) { await transport.sendMail(mail); return { sent: true, mock: false }; }
  if (!smtpConfigured()) {
    log("info", "alert mock transport", { recipients: to.length, subject: mail.subject });
    return { sent: false, mock: true };
  }
  const t = nodemailer.createTransport({ host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587), secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
  await t.sendMail(mail);
  return { sent: true, mock: false };
}
