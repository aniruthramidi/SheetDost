// Retry selection + stuck-run detection (pure, tested).
export interface RowResultLike { status: string; uniqueKey?: string | null }
export function selectRetryKeys(rows: RowResultLike[]): { keys: string[]; unretryable: number } {
  const keys = new Set<string>(); let unretryable = 0;
  for (const r of rows) {
    if (r.status !== "FAILED") continue;
    if (r.uniqueKey) keys.add(r.uniqueKey.toLowerCase()); else unretryable++;
  }
  return { keys: [...keys], unretryable };
}
export const RUN_TIMEOUT_MINUTES = () => Number(process.env.RUN_TIMEOUT_MINUTES ?? 30);
export function isStuck(run: { status: string; createdAt: Date; startedAt?: Date | null },
  now = new Date(), timeoutMinutes = RUN_TIMEOUT_MINUTES()): boolean {
  if (run.status !== "QUEUED" && run.status !== "RUNNING") return false;
  const since = (run.status === "RUNNING" && run.startedAt ? run.startedAt : run.createdAt).getTime();
  return now.getTime() - since > timeoutMinutes * 60_000;
}
