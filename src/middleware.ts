import { NextResponse, type NextRequest } from "next/server";
import { RateLimiter } from "@/lib/platform/rate-limit";
// 20 auth attempts / 5 min / IP (sign-in, sign-up, password endpoints).
const authLimiter = new RateLimiter(20, 5 * 60_000);
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  // No inline-script CSP: Next.js needs nonces for that; add when hardening.
};
export function middleware(req: NextRequest) {
  if (req.method === "POST" && req.nextUrl.pathname.startsWith("/api/auth/")) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const { allowed, retryAfterSeconds } = authLimiter.check(ip);
    if (!allowed) return NextResponse.json(
      { error: "Too many attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds), ...SECURITY_HEADERS } });
  }
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
