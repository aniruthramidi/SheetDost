ALTER TABLE "Connection" ADD COLUMN "zohoAccountsServer" TEXT;
ALTER TABLE "Connection" ADD COLUMN "isMock" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Connection" ADD COLUMN "lastError" TEXT;
CREATE UNIQUE INDEX "Connection_workspaceId_provider_key" ON "Connection"("workspaceId", "provider");
