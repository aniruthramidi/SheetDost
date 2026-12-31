import Link from "next/link";
import { InteractiveOnboarding } from "./interactive-onboarding";
export const metadata = { title: "SheetDost demo — see onboarding in 30 seconds" };
export default function Demo() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-bold">See SheetDost in 30 seconds</h1>
      <p className="mt-2 text-zinc-600">
        This is the real onboarding flow with demo data — no account needed.
        Connect Google, connect Zoho, match columns, run. That&apos;s the whole product.
      </p>
      <div className="mt-8"><InteractiveOnboarding /></div>
      <p className="mt-6 text-sm text-zinc-500">
        Demo data only — nothing here touches a real sheet or CRM.{" "}
        <Link href="/signup" className="underline">Sign up</Link> or{" "}
        <Link href="/" className="underline">back to home</Link>.
      </p>
    </main>
  );
}
