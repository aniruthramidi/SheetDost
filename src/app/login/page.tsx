"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signIn } from "@/lib/auth/client";
import { validateEmail } from "@/lib/auth/email-validation";
import { Aricon, iconLogin, iconArrowRight } from "@aricons/react";
export default function Login() {
  const router = useRouter(); const [error, setError] = useState("");
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const check = validateEmail(f.get("email"));
    if (!check.ok) { setError(check.error); return; }
    const { error } = await signIn.email({ email: check.email, password: String(f.get("password")) });
    if (error) setError(error.message && error.status !== 500 ? error.message : "Something went wrong. Please try again in a moment."); else router.push("/dashboard");
  }
  return (
    <main className="mx-auto max-w-sm px-6 py-24">
      <h1 className="text-2xl font-bold">Log in</h1>
      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-3">
        <input name="email" type="email" required autoComplete="email" aria-label="Email" placeholder="Email" className="w-full rounded-lg border px-3 py-2" />
        <input name="password" type="password" required autoComplete="current-password" aria-label="Password" placeholder="Password" className="w-full rounded-lg border px-3 py-2" />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 py-2.5 text-white"><Aricon icon={iconLogin} size={16} morph={{ states: { hover: iconArrowRight } }} />Log in</button>
      </form>
      <p className="mt-4 text-sm">No account? <Link href="/signup" className="underline">Sign up</Link></p>
    </main>
  );
}
