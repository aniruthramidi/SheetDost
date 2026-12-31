// Separate worker process: npm run worker. Real sync processor (Phase 3).
// One active run per sync: enqueue guard + atomic QUEUED->RUNNING claim.
import { Worker } from "bullmq";
import { redisConnection, type SyncRunJob } from "../lib/platform/queue";
import { executeRun, startScheduledRun, sweepStuckRuns } from "../lib/sync/service";
import { log, reportError } from "../lib/platform/logger";
const worker = new Worker<SyncRunJob>("sync-runs", async (job) => {
  const { syncId, runId, workspaceId } = job.data;
  log("info", "worker job", { job: job.name, syncId, runId: runId ?? "scheduled" });
  return runId ? executeRun(runId) : startScheduledRun(syncId, workspaceId);
}, { connection: redisConnection(), concurrency: 2 });
worker.on("failed", (job, err) => { void reportError(err, { jobId: job?.id }); });
log("info", "worker listening", { queue: "sync-runs" });
// Stuck-run sweep every 5 min: QUEUED/RUNNING past RUN_TIMEOUT_MINUTES -> FAILED + alert.
setInterval(() => { sweepStuckRuns().then((n) => { if (n) log("warn", "swept stuck runs", { count: n }); })
  .catch((e) => { void reportError(e, { sweep: true }); }); }, 5 * 60_000).unref();
