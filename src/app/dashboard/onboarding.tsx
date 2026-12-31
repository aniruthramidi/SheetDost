import { Aricon, iconCheck, iconBadgeCheck, iconSparkles, iconArrowRight } from "@aricons/react";
import { onboardingSteps, onboardingProgress, type OnboardingState } from "@/lib/workspaces/onboarding";
export function OnboardingChecklist({ state, workspaceId }:
  { state: OnboardingState; workspaceId?: string }) {
  const steps = onboardingSteps(state, workspaceId);
  const p = onboardingProgress(steps);
  if (p.complete) return null;
  return (
    <section className="mt-8 rounded-lg border bg-white p-5" aria-label="Getting started">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold"><Aricon icon={iconSparkles} size={20} morph={{ states: { hover: iconCheck } }} />Get your first sync running</h2>
        <span className="text-sm text-zinc-500">{p.done} of {p.total} done</span>
      </div>
      <div className="mt-3 h-2 rounded bg-zinc-100" role="progressbar"
        aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-2 rounded bg-zinc-900 transition-all duration-700" style={{ width: `${p.percent}%` }} />
      </div>
      <ol className="mt-4 space-y-3">
        {steps.map((s, i) => (
          <li key={s.id} className={`sd-fade-slide flex gap-3 rounded-lg p-2 ${p.next?.id === s.id ? "bg-zinc-50 ring-1 ring-zinc-200" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
            <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${s.done ? "bg-green-100 text-green-800" : "bg-zinc-100 text-zinc-600"}`}>{s.done ? <Aricon icon={iconCheck} size={14} morph={{ states: { hover: iconBadgeCheck } }} /> : i + 1}</span>
            <div>
              <p className={`font-medium ${s.done ? "text-zinc-400 line-through" : ""}`}>{s.title}</p>
              <p className="text-sm text-zinc-600">{s.description}</p>
              {!s.done && s.href && p.next?.id === s.id &&
                <a href={s.href} className="flex items-center gap-1 text-sm font-medium underline">Do this next<Aricon icon={iconArrowRight} size={15} morph={{ states: { hover: iconCheck } }} /></a>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
