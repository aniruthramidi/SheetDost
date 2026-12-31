import { Queue } from "bullmq";
import IORedis from "ioredis";
export const redisConnection = () =>
  new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: null });
// runId absent = scheduled tick; worker creates the run if none is active.
export interface SyncRunJob { syncId: string; runId?: string; workspaceId: string; trigger?: string }
let queue: Queue<SyncRunJob> | undefined;
export function syncQueue(): Queue<SyncRunJob> {
  queue ??= new Queue<SyncRunJob>("sync-runs", { connection: redisConnection() });
  return queue;
}
export async function enqueueRun(job: Required<Pick<SyncRunJob, "runId">> & SyncRunJob) {
  // jobId = runId dedupes double-enqueue of the same run.
  return syncQueue().add("run", job, { jobId: job.runId, attempts: 1,
    removeOnComplete: 100, removeOnFail: 100 });
}
export async function upsertSchedule(syncId: string, workspaceId: string, cron: string | null) {
  const q = syncQueue();
  const existing = await q.getRepeatableJobs();
  for (const j of existing) if (j.id === `sched-${syncId}`) await q.removeRepeatableByKey(j.key);
  if (!cron) return;
  await q.add("scheduled", { syncId, workspaceId, trigger: "schedule" },
    { repeat: { pattern: cron }, jobId: `sched-${syncId}` });
}
