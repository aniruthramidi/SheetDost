"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signUp } from "@/lib/auth/client";
import { validateEmail } from "@/lib/auth/email-validation";
import { Aricon, iconPlus, iconCheck } from "@aricons/react";
export default function Signup() {
  const router = useRouter(); const [error, setError] = useState("");
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const check = validateEmail(f.get("email"));
    if (!check.ok) { setError(check.error); return; }
    const { error } = await signUp.email({ name: String(f.get("name")), email: check.email, password: String(f.get("password")) });
    if (error) setError(error.message && error.status !== 500 ? error.message : "Something went wrong. Please try again in a moment."); else router.push("/dashboard");
  }
  return (
    <main className="mx-auto max-w-sm px-6 py-24">
      <h1 className="text-2xl font-bold">Create your account</h1>
      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-3">
        <input name="name" required autoComplete="name" aria-label="Your name" placeholder="Your name" className="w-full rounded-lg border px-3 py-2" />
        <input name="email" type="email" required autoComplete="email" aria-label="Email" placeholder="Email" className="w-full rounded-lg border px-3 py-2" />
        <input name="password" type="password" required minLength={8} autoComplete="new-password" aria-label="Password (8 or more characters)" placeholder="Password (8+ characters)" className="w-full rounded-lg border px-3 py-2" />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 py-2.5 text-white"><Aricon icon={iconPlus} size={16} morph={{ states: { hover: iconCheck } }} />Sign up</button>
      </form>
      <p className="mt-4 text-sm">Already have an account? <Link href="/login" className="underline">Log in</Link></p>
    </main>
  );
}
