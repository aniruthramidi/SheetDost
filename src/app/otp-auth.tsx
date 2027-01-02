"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient, signIn, signUp } from "@/lib/auth/client";
import { validateEmail } from "@/lib/auth/email-validation";

export default function OtpAuth({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [tab, setTab] = useState<"otp" | "password">("otp");
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState(""); const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0); const [shake, setShake] = useState(0);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => { if (!resendIn) return; const t = setTimeout(() => setResendIn(resendIn - 1), 1000); return () => clearTimeout(t); }, [resendIn]);
  // WebOTP: Chrome/Android offers the SMS/email code automatically.
  useEffect(() => {
    if (step !== "code" || !("OTPCredential" in window)) return;
    const ac = new AbortController();
    navigator.credentials.get({ otp: { transport: ["sms"] }, signal: ac.signal } as CredentialRequestOptions)
      .then(c => { const code = (c as unknown as { code?: string })?.code; if (code) setDigit(0, code); })
      .catch(() => {});
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  async function sendCode() {
    const check = validateEmail(email); if (!check.ok) { setError(check.error); return; }
    setBusy(true); setError("");
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email: check.email, type: "sign-in" });
    setBusy(false);
    if (error) { setError(error.message ?? "Could not send code. Try again."); return; }
    setEmail(check.email); setStep("code"); setDigits(Array(6).fill("")); setResendIn(30);
    setTimeout(() => boxes.current[0]?.focus(), 60);
  }
  async function verify(code: string) {
    if (code.length !== 6 || busy) return;
    setBusy(true); setError("");
    const { error } = await signIn.emailOtp({ email, otp: code });
    setBusy(false);
    if (error) { setError(error.message ?? "Wrong or expired code."); setShake(s => s + 1); setDigits(Array(6).fill("")); boxes.current[0]?.focus(); return; }
    setStep("done"); setTimeout(() => router.push("/dashboard"), 700);
  }
  function setDigit(i: number, v: string) {
    const d = v.replace(/\D/g, "");
    if (d.length > 1) { const start = d.length >= 6 ? 0 : i; const next = [...digits]; d.slice(0, 6 - start).split("").forEach((c, j) => next[start + j] = c); setDigits(next); boxes.current[Math.min(5, start + d.length)]?.focus(); if (next.join("").length === 6) verify(next.join("")); return; }
    const next = [...digits]; next[i] = d; setDigits(next);
    if (d && i < 5) boxes.current[i + 1]?.focus();
    if (next.join("").length === 6) verify(next.join(""));
  }
  async function passwordSubmit(e: React.FormEvent) {
    e.preventDefault(); const check = validateEmail(email); if (!check.ok) { setError(check.error); return; }
    setBusy(true); setError("");
    const r = mode === "signup"
      ? await signUp.email({ name, email: check.email, password })
      : await signIn.email({ email: check.email, password });
    setBusy(false);
    if (r.error) setError(r.error.message ?? "Something went wrong."); else router.push("/dashboard");
  }
  const input = "w-full rounded-xl border px-4 py-3 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-500/30";
  return (
    <main className="mx-auto max-w-sm px-6 py-16 sd-fade-slide">
      <h1 className="text-3xl font-bold">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-sm opacity-70">Code email pe aayega, password yaad rakhne ki tension nahi.</p>
      <div className="mt-6 grid grid-cols-2 rounded-xl border p-1 text-sm font-semibold">
        {(["otp", "password"] as const).map(t => (
          <button key={t} onClick={() => { setTab(t); setError(""); }}
            className={`rounded-lg py-2 transition ${tab === t ? "bg-red-600 text-white" : "opacity-60 hover:opacity-100"}`}>
            {t === "otp" ? "Email code" : "Password"}</button>))}
      </div>
      {step === "done" ? (
        <div className="mt-10 text-center sd-pop"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-500 text-3xl text-white">✓</div>
        <p className="mt-4 font-semibold">Verified! Dashboard khul raha hai…</p></div>
      ) : tab === "otp" && step === "email" ? (
        <form className="mt-6 space-y-3" onSubmit={e => { e.preventDefault(); sendCode(); }}>
          {mode === "signup" && <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" autoComplete="name" className={input} />}
          <input value={email} onChange={e => setEmail(e.target.value)} type="email" placeholder="Email" autoComplete="email" className={input} />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-red-600 py-3 font-semibold text-white transition hover:bg-red-500 active:scale-[.98] disabled:opacity-50">
            {busy ? "Code bhej raha hai…" : "Send code"}</button>
        </form>
      ) : tab === "otp" ? (
        <div className="mt-6" key={shake} style={shake ? { animation: "sd-shake .4s" } : undefined}>
          <p className="text-sm">6-digit code sent to <b>{email}</b> · expires in 10 min</p>
          <div className="mt-4 flex justify-between gap-2" onPaste={e => { e.preventDefault(); setDigit(0, e.clipboardData.getData("text")); }}>
            {digits.map((d, i) => (
              <input key={i} ref={el => { boxes.current[i] = el; }} value={d} inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" name={i === 0 ? "one-time-code" : `otp-${i + 1}`}
                aria-label={`Digit ${i + 1}`} onChange={e => setDigit(i, e.target.value)}
                onKeyDown={e => { if (e.key === "Backspace" && !digits[i] && i > 0) boxes.current[i - 1]?.focus(); }}
                className={`h-14 w-12 rounded-xl border text-center text-2xl font-bold outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-500/30 ${d ? "border-red-500 sd-pop" : ""}`} />))}
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
          <button disabled={busy || digits.join("").length !== 6} onClick={() => verify(digits.join(""))}
            className="mt-5 w-full rounded-xl bg-red-600 py-3 font-semibold text-white transition hover:bg-red-500 active:scale-[.98] disabled:opacity-50">
            {busy ? "Checking…" : "Verify & continue"}</button>
          <div className="mt-4 flex justify-between text-sm">
            <button className="underline" onClick={() => setStep("email")}>Change email</button>
            <button disabled={resendIn > 0 || busy} className="underline disabled:no-underline disabled:opacity-50" onClick={sendCode}>
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}</button>
          </div>
        </div>
      ) : (
        <form className="mt-6 space-y-3" onSubmit={passwordSubmit}>
          {mode === "signup" && <input value={name} onChange={e => setName(e.target.value)} required placeholder="Your name" autoComplete="name" className={input} />}
          <input value={email} onChange={e => setEmail(e.target.value)} type="email" required placeholder="Email" autoComplete="email" className={input} />
          <input value={password} onChange={e => setPassword(e.target.value)} type="password" required minLength={8} placeholder="Password (8+ characters)"
            autoComplete={mode === "signup" ? "new-password" : "current-password"} className={input} />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-zinc-900 py-3 font-semibold text-white transition active:scale-[.98] disabled:opacity-50 dark:bg-white dark:text-zinc-900">
            {busy ? "Please wait…" : mode === "signup" ? "Sign up" : "Log in"}</button>
        </form>
      )}
      <p className="mt-6 text-sm">{mode === "signup" ? <>Already have an account? <Link href="/login" className="underline">Log in</Link></>
        : <>No account? <Link href="/signup" className="underline">Sign up</Link></>}</p>
      <style>{`@keyframes sd-shake{0%,100%{transform:none}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}`}</style>
    </main>
  );
}
