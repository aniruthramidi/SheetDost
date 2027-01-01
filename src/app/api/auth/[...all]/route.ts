import { auth } from "@/lib/auth/server";
import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse, type NextRequest } from "next/server";
import { validateEmail } from "@/lib/auth/email-validation";
import { validateEmailWithDns } from "@/lib/auth/email-dns";
import { isDatabaseConfigured, DEMO_MODE_MESSAGE } from "@/lib/platform/service-status";
import { verifyOtpMail } from "@/lib/auth/otp-mail";

const handler = toNextJsHandler(auth.handler);
export const GET = handler.GET;

// Server-side email gate in front of Better Auth: strict format + fake/
// disposable domain block on sign-up and sign-in, plus a DNS MX check on
// sign-up so unregistered "@anything.com" domains are rejected. The UI runs
// the same format checks for instant feedback, but this is the enforcement.
export async function POST(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const isSignUp = path.endsWith("/sign-up/email");
  const isSignIn = path.endsWith("/sign-in/email");
  const isOtp = path.includes("/email-otp/") || path.endsWith("/sign-in/email-otp");
  if ((isSignUp || isSignIn || isOtp) && !isDatabaseConfigured())
    return NextResponse.json({ code: "DEMO_MODE", message: DEMO_MODE_MESSAGE }, { status: 503 });
  if (isSignUp || isSignIn || isOtp) {
    const body = await req.clone().json().catch(() => null) as { email?: unknown } | null;
    const check = validateEmail(body?.email);
    if (!check.ok)
      return NextResponse.json({ code: "INVALID_EMAIL", message: check.error }, { status: 400 });
    if (isSignUp) {
      const dnsCheck = await validateEmailWithDns(check.email);
      if (!dnsCheck.ok)
        return NextResponse.json({ code: "INVALID_EMAIL_DOMAIN", message: dnsCheck.error }, { status: 400 });
    }
  }
  if (path.endsWith("/email-otp/send-verification-otp")) {
    try { await verifyOtpMail(); }
    catch {
      return NextResponse.json({ code: "OTP_EMAIL_FAILED",
        message: "Could not send the code email. Check the sender mailbox app password." }, { status: 502 });
    }
  }
  try { return await handler.POST(req); }
  catch { return NextResponse.json({ code: "DEMO_MODE", message: DEMO_MODE_MESSAGE }, { status: 503 }); }
}
