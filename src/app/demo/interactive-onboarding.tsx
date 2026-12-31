"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Aricon, iconCheck, iconBadgeCheck, iconArrowRight, iconRefresh, iconSwap, iconSparkles, iconBolt } from "@aricons/react";

const STEPS = [
  { title: "Create your workspace", blurb: "One home for your connections and syncs. Takes ten seconds." },
  { title: "Connect Google Sheets", blurb: "Pick the sheet with your leads. We only ever read the sheet you choose." },
  { title: "Connect Zoho CRM", blurb: "Contacts and Leads only — and SheetDost never deletes anything." },
  { title: "Match your columns", blurb: "Sheet column → Zoho field. Preview shows exactly what will happen." },
  { title: "Run your first sync", blurb: "Watch rows land in Zoho. Re-runs update, never duplicate." },
];
const ROWS = [
  { name: "Asha Verma", email: "asha@acme.in", result: "Created", tone: "bg-green-100 text-green-800" },
  { name: "Ravi Kumar", email: "ravi@beta.co", result: "Created", tone: "bg-green-100 text-green-800" },
  { name: "Priya Nair", email: "priya@gamma.io", result: "Updated", tone: "bg-sky-100 text-sky-800" },
  { name: "Arjun Shah", email: "arjun@delta.in", result: "Created", tone: "bg-green-100 text-green-800" },
  { name: "(missing email)", email: "—", result: "Skipped safely", tone: "bg-amber-100 text-amber-800" },
  { name: "Asha Verma (again)", email: "asha@acme.in", result: "No duplicate", tone: "bg-violet-100 text-violet-800" },
];
const MAP = [["Full Name", "Last Name"], ["Email Address", "Email"], ["Mobile", "Phone"], ["Company", "Account Name"]];

export function InteractiveOnboarding() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [rowsShown, setRowsShown] = useState(0);
  const reduced = useRef(false);
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced.current) setPlaying(false);
  }, []);
  // Auto-advance through steps while playing (not on the sync step: rows drive it).
  useEffect(() => {
    if (!playing || step >= STEPS.length - 1) return;
    const t = setTimeout(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 2600);
    return () => clearTimeout(t);
  }, [playing, step]);
  // Stagger demo rows in on the final step.
  useEffect(() => {
    if (step !== STEPS.length - 1) { setRowsShown(0); return; }
    if (reduced.current) { setRowsShown(ROWS.length); return; }
    setRowsShown(0);
    const iv = setInterval(() => setRowsShown((n) => {
      if (n >= ROWS.length) { clearInterval(iv); return n; } return n + 1;
    }), 450);
    return () => clearInterval(iv);
  }, [step]);
  const done = step === STEPS.length - 1 && rowsShown >= ROWS.length;
  const percent = Math.round(((step + (done ? 1 : 0.35)) / STEPS.length) * 100);

  return (
    <section aria-label="Interactive onboarding demo" className="rounded-2xl border bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Aricon icon={iconSparkles} size={20} morph={{ states: { hover: iconBolt } }} />
          {done ? "That's it — you're synced 🎉" : STEPS[step].title}
        </h2>
        <span className="text-sm text-zinc-500">Step {Math.min(step + 1, STEPS.length)} of {STEPS.length}</span>
      </div>
      <div className="mt-3 flex gap-1.5" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Onboarding progress">
        {STEPS.map((s, i) => (
          <button key={s.title} aria-label={`Go to step ${i + 1}: ${s.title}`} onClick={() => { setPlaying(false); setStep(i); }}
            className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100">
            <span className="block h-full rounded-full bg-zinc-900 transition-all duration-700"
              style={{ width: i < step || done ? "100%" : i === step ? "55%" : "0%" }} />
          </button>
        ))}
      </div>
      <p key={step} className="sd-fade-slide mt-4 text-sm text-zinc-600">
        {done ? "4 created, 1 updated, 1 skipped safely, zero duplicates — exactly like the real thing." : STEPS[step].blurb}
      </p>

      <div key={`panel-${step}`} className="sd-fade-slide mt-5 min-h-44 rounded-xl bg-zinc-50 p-4">
        {step === 0 && (
          <div className="space-y-3">
            <label className="text-sm font-medium">Workspace name</label>
            <div className="rounded-lg border bg-white px-3 py-2.5">My Business<span className="sd-blink ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-zinc-900" /></div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-sm text-green-800 sd-pop">
              <Aricon icon={iconCheck} size={14} /> Workspace ready
            </span>
          </div>
        )}
        {(step === 1 || step === 2) && (
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <div className="flex items-center gap-4 text-sm font-medium">
              <span className="rounded-xl border bg-white px-4 py-3">{step === 1 ? "📗 Google Sheets" : "🟥 Zoho CRM"}</span>
              <Aricon icon={iconSwap} size={22} morph={{ states: { hover: iconRefresh } }} />
              <span className="rounded-xl border bg-white px-4 py-3">SheetDost</span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-sm text-green-800 sd-pop">
              <Aricon icon={iconBadgeCheck} size={15} /> Connected securely
            </span>
            <p className="text-xs text-zinc-500">{step === 1 ? "Read-only, only the sheet you pick." : "India / EU / US region detected automatically."}</p>
          </div>
        )}
        {step === 3 && (
          <ul className="space-y-2">
            {MAP.map(([from, to], i) => (
              <li key={from} className="sd-fade-slide flex items-center gap-3 text-sm" style={{ animationDelay: `${i * 160}ms` }}>
                <span className="flex-1 rounded-lg border bg-white px-3 py-2">{from}</span>
                <Aricon icon={iconArrowRight} size={16} />
                <span className="flex-1 rounded-lg border bg-white px-3 py-2 font-medium">{to}</span>
                <Aricon icon={iconCheck} size={16} />
              </li>
            ))}
          </ul>
        )}
        {step === 4 && (
          <ul className="space-y-2">
            {ROWS.slice(0, rowsShown).map((r) => (
              <li key={r.email + r.name} className="sd-fade-slide flex items-center justify-between gap-3 rounded-lg border bg-white px-3 py-2 text-sm">
                <span><span className="font-medium">{r.name}</span> <span className="text-zinc-500">{r.email}</span></span>
                <span className={`sd-pop rounded-full px-2.5 py-0.5 text-xs font-medium ${r.tone}`}>{r.result}</span>
              </li>
            ))}
            {rowsShown < ROWS.length && (
              <li className="flex items-center gap-2 px-1 py-1 text-sm text-zinc-500">
                <span className="sd-spin inline-block"><Aricon icon={iconRefresh} size={15} /></span> Syncing rows to Zoho…
              </li>
            )}
          </ul>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button onClick={() => { setPlaying(false); setStep((s) => Math.max(0, s - 1)); }} disabled={step === 0}
          className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40">Back</button>
        {step < STEPS.length - 1 ? (
          <button onClick={() => { setPlaying(false); setStep((s) => s + 1); }}
            className="flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm text-white transition hover:scale-[1.03] active:scale-95">
            Next<Aricon icon={iconArrowRight} size={15} morph={{ states: { hover: iconCheck } }} />
          </button>
        ) : (
          <button onClick={() => { setStep(0); setPlaying(true); }}
            className="flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-sm text-white transition hover:scale-[1.03] active:scale-95">
            <Aricon icon={iconRefresh} size={15} /> Replay demo
          </button>
        )}
        <button onClick={() => setPlaying((p) => !p)} className="text-sm underline">
          {playing ? "Pause auto-play" : "Auto-play"}
        </button>
        {done && <Link href="/signup" className="ml-auto text-sm font-medium underline">Create my account →</Link>}
      </div>
    </section>
  );
}
