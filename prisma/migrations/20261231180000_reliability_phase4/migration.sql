ALTER TABLE "Workspace" ADD COLUMN "emailAlerts" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Sync" ADD COLUMN "emailAlerts" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "SyncRun" ADD COLUMN "retryOfRunId" TEXT;
ALTER TABLE "SyncRun" ADD COLUMN "onlyKeys" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "SyncRun" ADD COLUMN "alertSentAt" TIMESTAMP(3);
CREATE INDEX "RowResult_runId_status_idx" ON "RowResult"("runId", "status");
