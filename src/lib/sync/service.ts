import { prisma } from "../platform/db";
import { requireMembership } from "../workspaces/service";
import { sourceConnector, destConnector } from "../connectors/factory";
import { parseSpreadsheetId } from "../connectors/google-sheets";
import { planSync, dryRun, executePlan, canStartRun, SCHEDULES, type Mapping } from "./engine";
import { enqueueRun, upsertSchedule } from "../platform/queue";
import { plainError } from "../runs/errors";
import { shouldAlert, alertRecipients, sendAlert } from "../runs/alerts";
import { selectRetryKeys, isStuck, RUN_TIMEOUT_MINUTES } from "../runs/reliability";
// All queries workspace-scoped: requireMembership first, then filter by
// workspaceId on every sync lookup (isolation boundary).
async function getSync(userId: string, workspaceId: string, syncId: string, role: "MEMBER" | "ADMIN" = "MEMBER") {
  await requireMembership(userId, workspaceId, role);
  const sync = await prisma.sync.findFirst({ where: { id: syncId, workspaceId },
    include: { mappings: true } });
  if (!sync) throw new Error("NOT_FOUND");
  return sync;
}
export async function listSyncs(userId: string, workspaceId: string) {
  await requireMembership(userId, workspaceId);
  return prisma.sync.findMany({ where: { workspaceId }, include: { mappings: true,
    runs: { orderBy: { createdAt: "desc" }, take: 5 } }, orderBy: { createdAt: "desc" } });
}
export async function createSync(userId: string, workspaceId: string, name: string) {
  await requireMembership(userId, workspaceId, "ADMIN");
  const [google, zoho] = await Promise.all([
    prisma.connection.findUnique({ where: { workspaceId_provider: { workspaceId, provider: "GOOGLE" } } }),
    prisma.connection.findUnique({ where: { workspaceId_provider: { workspaceId, provider: "ZOHO" } } }),
  ]);
  return prisma.sync.create({ data: { workspaceId, name,
    sourceConnectionId: google?.id, destConnectionId: zoho?.id } });
}
export interface SyncConfigInput {
  name?: string; spreadsheet?: string; spreadsheetName?: string; sheetTab?: string;
  zohoModule?: string; uniqueKeyField?: string; blankOverwrite?: boolean;
  headerRow?: number; schedule?: string; mappings?: Mapping[]; emailAlerts?: boolean;
}
export async function updateSync(userId: string, workspaceId: string, syncId: string, input: SyncConfigInput) {
  const sync = await getSync(userId, workspaceId, syncId, "ADMIN");
  const spreadsheetId = input.spreadsheet !== undefined
    ? (parseSpreadsheetId(input.spreadsheet) ?? input.spreadsheet) : undefined;
  if (input.zohoModule && !["Contacts", "Leads"].includes(input.zohoModule))
    throw new Error("Beta supports Contacts and Leads only");
  const cron = input.schedule !== undefined ? SCHEDULES[input.schedule] : undefined;
  if (input.schedule !== undefined && !(input.schedule in SCHEDULES)) throw new Error("Unknown schedule");
  const updated = await prisma.$transaction(async (tx: typeof prisma) => {
    if (input.mappings) {
      await tx.fieldMapping.deleteMany({ where: { syncId } });
      if (input.mappings.length) await tx.fieldMapping.createMany({
        data: input.mappings.map((m) => ({ syncId, sourceColumn: m.sourceColumn, destField: m.destField })) });
    }
    return tx.sync.update({ where: { id: syncId }, data: {
      ...(input.name ? { name: input.name } : {}),
      ...(spreadsheetId !== undefined ? { spreadsheetId } : {}),
      ...(input.spreadsheetName !== undefined ? { spreadsheetName: input.spreadsheetName } : {}),
      ...(input.sheetTab !== undefined ? { sheetTab: input.sheetTab } : {}),
      ...(input.zohoModule !== undefined ? { zohoModule: input.zohoModule } : {}),
      ...(input.uniqueKeyField !== undefined ? { uniqueKeyField: input.uniqueKeyField } : {}),
      ...(input.blankOverwrite !== undefined ? { blankOverwrite: input.blankOverwrite } : {}),
      ...(input.emailAlerts !== undefined ? { emailAlerts: input.emailAlerts } : {}),
      ...(input.headerRow !== undefined ? { headerRow: input.headerRow } : {}),
      ...(input.schedule !== undefined ? { scheduleCron: cron } : {}),
      status: "ACTIVE",
    }, include: { mappings: true } });
  });
  if (input.schedule !== undefined) {
    try { await upsertSchedule(syncId, workspaceId, cron ?? null); }
    catch { /* Redis down: schedule saved in DB, re-applied on next update/worker boot */ }
  }
  void sync; return updated;
}
export async function deleteSync(userId: string, workspaceId: string, syncId: string) {
  await getSync(userId, workspaceId, syncId, "ADMIN");
  try { await upsertSchedule(syncId, workspaceId, null); } catch { /* redis optional */ }
  return prisma.sync.delete({ where: { id: syncId } });
}
function assertConfigured(sync: { spreadsheetId: string | null; sheetTab: string | null;
  zohoModule: string | null; uniqueKeyField: string | null; mappings: Mapping[] }) {
  if (!sync.spreadsheetId || !sync.sheetTab) throw new Error("Pick a spreadsheet and tab first");
  if (!sync.zohoModule) throw new Error("Pick a Zoho module first");
  if (!sync.uniqueKeyField) throw new Error("Choose a unique key first");
  if (!sync.mappings.length) throw new Error("Map at least one column first");
  if (!sync.mappings.some((m) => m.destField === sync.uniqueKeyField))
    throw new Error("Unique key field must be mapped from a column");
}
async function buildPlan(workspaceId: string, sync: Awaited<ReturnType<typeof getSync>>, onlyKeys?: string[]) {
  assertConfigured(sync);
  const [source, dest] = await Promise.all([sourceConnector(workspaceId), destConnector(workspaceId)]);
  const [rows, destFields, links] = await Promise.all([
    source.readRows(sync.spreadsheetId!, sync.sheetTab!),
    dest.listFields(sync.zohoModule!),
    prisma.recordLink.findMany({ where: { syncId: sync.id } }),
  ]);
  const cfg = { mappings: sync.mappings, uniqueKeyField: sync.uniqueKeyField!,
    destFields, blankOverwrite: sync.blankOverwrite };
  let plan = planSync(rows, cfg, new Map(links.map((l: typeof links[number]) =>
    [l.uniqueKey, { uniqueKey: l.uniqueKey, destRecordId: l.destRecordId, rowHash: l.rowHash }])));
  if (onlyKeys?.length) { const want = new Set(onlyKeys.map((k) => k.toLowerCase()));
    plan = plan.filter((r) => r.uniqueKey && want.has(r.uniqueKey)); } // retry-failed only
  return { plan, cfg, dest, isMock: source.isMock || dest.isMock };
}
export async function previewSync(userId: string, workspaceId: string, syncId: string) {
  const sync = await getSync(userId, workspaceId, syncId);
  const { plan, isMock } = await buildPlan(workspaceId, sync);
  return { ...dryRun(plan), isMock }; // dry run: no CRM writes, no run record
}
export async function startRun(userId: string, workspaceId: string, syncId: string) {
  const sync = await getSync(userId, workspaceId, syncId, "ADMIN");
  assertConfigured(sync);
  const active = await prisma.syncRun.findMany({ where: { syncId,
    status: { in: ["QUEUED", "RUNNING"] } }, select: { status: true } });
  if (!canStartRun(active)) throw new Error("ALREADY_RUNNING");
  const run = await prisma.syncRun.create({ data: { syncId, trigger: "manual" } });
  try { await enqueueRun({ syncId, runId: run.id, workspaceId, trigger: "manual" }); }
  catch (e) {
    await prisma.syncRun.update({ where: { id: run.id },
      data: { status: "FAILED", error: "Queue unavailable (is Redis running?)", finishedAt: new Date() } });
    throw e;
  }
  return run;
}
// Worker entry: claim run atomically (QUEUED->RUNNING) = one active run lock.
export async function executeRun(runId: string) {
  const claimed = await prisma.syncRun.updateMany({ where: { id: runId, status: "QUEUED" },
    data: { status: "RUNNING", startedAt: new Date() } });
  if (claimed.count === 0) return { skipped: true }; // already running/finished
  const run = await prisma.syncRun.findUnique({ where: { id: runId },
    include: { sync: { include: { mappings: true } } } });
  if (!run) return { skipped: true };
  const sync = run.sync;
  try {
    const work = (async () => {
    const { plan, cfg, dest } = await buildPlan(sync.workspaceId, sync, run.onlyKeys);
    const result = await executePlan(plan, { ...cfg, module: sync.zohoModule! }, dest,
      async (link) => { await prisma.recordLink.upsert({
        where: { syncId_uniqueKey: { syncId: sync.id, uniqueKey: link.uniqueKey } },
        create: { syncId: sync.id, ...link }, update: { destRecordId: link.destRecordId, rowHash: link.rowHash } }); });
    await prisma.$transaction([
      prisma.rowResult.createMany({ data: result.outcomes.map((o) => ({
        runId, rowIndex: o.rowIndex, uniqueKey: o.uniqueKey, status: o.status, error: o.error })) }),
      prisma.syncRun.updateMany({ where: { id: runId, status: "RUNNING" }, data: {
        status: result.failed ? (result.created + result.updated ? "PARTIAL" : "FAILED") : "SUCCEEDED",
        totalRows: plan.length, createdCount: result.created, updatedCount: result.updated,
        unchangedCount: result.unchanged, failedCount: result.failed, finishedAt: new Date() } }),
      prisma.sync.update({ where: { id: sync.id }, data: { lastRunAt: new Date() } }),
    ]);
    return result;
    })();
    const timeoutMs = RUN_TIMEOUT_MINUTES() * 60_000;
    const result = await Promise.race([work, new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error("Run timed out")), timeoutMs))]);
    await maybeAlert(runId);
    return result;
  } catch (e) {
    await prisma.syncRun.updateMany({ where: { id: runId, status: "RUNNING" },
      data: { status: "FAILED",
      error: e instanceof Error ? e.message : "Run failed", finishedAt: new Date() } });
    await maybeAlert(runId).catch(() => {});
    throw e;
  }
}
export async function startScheduledRun(syncId: string, workspaceId: string) {
  const sync = await prisma.sync.findFirst({ where: { id: syncId, workspaceId } });
  if (!sync || sync.status !== "ACTIVE" || !sync.scheduleCron) return { skipped: true };
  const active = await prisma.syncRun.findMany({ where: { syncId,
    status: { in: ["QUEUED", "RUNNING"] } }, select: { status: true } });
  if (!canStartRun(active)) return { skipped: true };
  const run = await prisma.syncRun.create({ data: { syncId, trigger: "schedule" } });
  return executeRun(run.id);
}
export async function catalog(userId: string, workspaceId: string,
  q: { spreadsheet?: string; tab?: string; module?: string }) {
  await requireMembership(userId, workspaceId);
  const [source, dest] = await Promise.all([sourceConnector(workspaceId), destConnector(workspaceId)]);
  const out: Record<string, unknown> = { isMock: source.isMock || dest.isMock,
    tables: await source.listTables(), modules: await dest.listModules() };
  const sheetId = q.spreadsheet ? (parseSpreadsheetId(q.spreadsheet) ?? q.spreadsheet) : undefined;
  if (sheetId && "describe" in source)
    out.spreadsheet = await (source as { describe(id: string): Promise<unknown> }).describe(sheetId);
  if (sheetId && q.tab) out.columns = await source.listColumns(sheetId, q.tab);
  if (q.module) out.fields = await dest.listFields(q.module);
  return out;
}

// ---- Phase 4: history, retry, alerts, stuck runs ----
// Alert owners/admins on FAILED/PARTIAL if both toggles on; once per run.
export async function maybeAlert(runId: string) {
  const run = await prisma.syncRun.findUnique({ where: { id: runId },
    include: { sync: { include: { workspace: { include: {
      memberships: { include: { user: true } } } } } } } });
  if (!run || run.alertSentAt) return { sent: false };
  const ws = run.sync.workspace;
  if (!shouldAlert(run.status, run.sync.emailAlerts, ws.emailAlerts)) return { sent: false };
  const to = alertRecipients(ws.memberships.map((m: typeof ws.memberships[number]) =>
    ({ role: m.role, email: m.user.email })));
  const res = await sendAlert(to, { status: run.status, syncName: run.sync.name,
    workspaceName: ws.name, created: run.createdCount, updated: run.updatedCount,
    failed: run.failedCount, total: run.totalRows, runId, workspaceId: ws.id });
  if (res.sent || res.mock)
    await prisma.syncRun.update({ where: { id: runId }, data: { alertSentAt: new Date() } });
  return res;
}
// Mark QUEUED/RUNNING runs older than RUN_TIMEOUT_MINUTES as FAILED + alert.
export async function sweepStuckRuns(now = new Date()) {
  const active = await prisma.syncRun.findMany({
    where: { status: { in: ["QUEUED", "RUNNING"] } } });
  const stuck = active.filter((r: typeof active[number]) => isStuck(r, now));
  for (const r of stuck) {
    await prisma.syncRun.updateMany({ where: { id: r.id, status: r.status },
      data: { status: "FAILED", error: "Run timed out (stuck)", finishedAt: now } });
    await maybeAlert(r.id).catch(() => {});
  }
  return stuck.length;
}
export async function listRuns(userId: string, workspaceId: string,
  q: { syncId?: string; status?: string } = {}) {
  await requireMembership(userId, workspaceId);
  await sweepStuckRuns().catch(() => {});
  const runs = await prisma.syncRun.findMany({
    where: { sync: { workspaceId, ...(q.syncId ? { id: q.syncId } : {}) },
      ...(q.status ? { status: q.status as never } : {}) },
    include: { sync: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" }, take: 100 });
  return runs.map((r: typeof runs[number]) => ({ ...r, error: r.error ? plainError(r.error) : null }));
}
export async function getRun(userId: string, workspaceId: string, runId: string,
  filter?: string) {
  await requireMembership(userId, workspaceId);
  const run = await prisma.syncRun.findFirst({
    where: { id: runId, sync: { workspaceId } }, // isolation: workspace via sync
    include: { sync: { select: { id: true, name: true, emailAlerts: true } },
      rowResults: { where: filter === "failed" ? { status: "FAILED" as const } : {},
        orderBy: { rowIndex: "asc" }, take: 500 } } });
  if (!run) throw new Error("NOT_FOUND");
  // Only key + plain error shown; never full customer records.
  return { ...run, error: run.error ? plainError(run.error) : null,
    rowResults: run.rowResults.map((r: typeof run.rowResults[number]) =>
      ({ ...r, error: r.error ? plainError(r.error) : null })) };
}
export async function retryFailed(userId: string, workspaceId: string, runId: string) {
  const prev = await getRun(userId, workspaceId, runId);
  await requireMembership(userId, workspaceId, "ADMIN");
  const all = await prisma.rowResult.findMany({ where: { runId } });
  const { keys, unretryable } = selectRetryKeys(all);
  if (!keys.length) throw new Error(unretryable
    ? "Failed rows have no unique key to retry by. Fix them in the sheet, then run the sync."
    : "No failed rows to retry");
  const sync = await getSync(userId, workspaceId, prev.syncId, "ADMIN");
  assertConfigured(sync);
  const active = await prisma.syncRun.findMany({ where: { syncId: sync.id,
    status: { in: ["QUEUED", "RUNNING"] } }, select: { status: true } });
  if (!canStartRun(active)) throw new Error("ALREADY_RUNNING");
  const run = await prisma.syncRun.create({ data: { syncId: sync.id,
    trigger: "retry", retryOfRunId: runId, onlyKeys: keys } });
  try { await enqueueRun({ syncId: sync.id, runId: run.id, workspaceId, trigger: "retry" }); }
  catch (e) { await prisma.syncRun.update({ where: { id: run.id },
    data: { status: "FAILED", error: "Queue unavailable (is Redis running?)", finishedAt: new Date() } });
    throw e; }
  return { ...run, retryKeys: keys.length, unretryable };
}
export async function setWorkspaceAlerts(userId: string, workspaceId: string, on: boolean) {
  await requireMembership(userId, workspaceId, "ADMIN");
  return prisma.workspace.update({ where: { id: workspaceId }, data: { emailAlerts: on } });
}
