import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "../platform/db";
import { emailOTP } from "better-auth/plugins";
import { sendOtpEmail } from "./otp-mail";
export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  plugins: [emailOTP({
    otpLength: 6, expiresIn: 600, allowedAttempts: 5, storeOTP: "hashed",
    rateLimit: { window: 60, max: 3 },
    async sendVerificationOTP({ email, otp }) { await sendOtpEmail(email, otp); },
  })],
});
