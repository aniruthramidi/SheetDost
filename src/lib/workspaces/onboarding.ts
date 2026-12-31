// Onboarding progress for non-technical users. Pure logic, unit-tested.
export interface OnboardingState { hasWorkspace: boolean; googleConnected: boolean;
  zohoConnected: boolean; syncCount: number; runCount: number }
export interface OnboardingStep { id: string; title: string; description: string;
  done: boolean; href: string | null }
export function onboardingSteps(s: OnboardingState, workspaceId?: string): OnboardingStep[] {
  const ws = workspaceId ? `/dashboard/${workspaceId}` : null;
  return [
    { id: "workspace", title: "Create your workspace", done: s.hasWorkspace, href: "/dashboard",
      description: "Your workspace keeps your connections and syncs together." },
    { id: "google", title: "Connect Google Sheets", done: s.googleConnected,
      href: ws && `${ws}/connections`, description: "Pick the spreadsheet with your contacts or leads. We only read the sheet you choose." },
    { id: "zoho", title: "Connect Zoho CRM", done: s.zohoConnected,
      href: ws && `${ws}/connections`, description: "Contacts and Leads only. SheetDost never deletes anything in Zoho." },
    { id: "sync", title: "Create your first sync", done: s.syncCount > 0,
      href: ws && `${ws}/syncs`, description: "Match your sheet columns to Zoho fields and preview before anything is sent." },
    { id: "run", title: "Run it once", done: s.runCount > 0,
      href: ws && `${ws}/syncs`, description: "Re-running is safe: existing contacts are updated, never duplicated." },
  ];
}
export function onboardingProgress(steps: OnboardingStep[]) {
  const done = steps.filter((x) => x.done).length;
  return { done, total: steps.length, percent: Math.round((done / steps.length) * 100),
    complete: done === steps.length, next: steps.find((x) => !x.done) ?? null };
}
