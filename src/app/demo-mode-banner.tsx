"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
// Shows a clear demo-mode notice when the database isn't connected yet,
// instead of letting signup/login fail with a blank error.
export function DemoModeBanner() {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    fetch("/api/health").then((r) => r.json())
      .then((h) => setDemo(h?.components?.database !== "ok"))
      .catch(() => setDemo(true));
  }, []);
  if (!demo) return null;
  return (
    <p className="sd-fade-slide mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="status">
      <strong>Demo mode:</strong> accounts aren&apos;t open yet — the database isn&apos;t connected.
      Meanwhile, <Link href="/demo" className="font-medium underline">try the interactive demo</Link> to
      see onboarding and a first sync in 30 seconds.
    </p>
  );
}
