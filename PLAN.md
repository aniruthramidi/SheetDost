# SheetDost — Plan (Phase 1: Foundation)

> Historical build plan. Current file layout, module rules and
> troubleshooting live in [ARCHITECTURE.md](ARCHITECTURE.md).

One-way Google Sheets → Zoho CRM sync for non-technical SMB users. Beta scope only;
two-way/billing/other integrations out of scope. Connector interface keeps engine generic.

## Stack
Next.js 15 + TypeScript, Tailwind 4, PostgreSQL + Prisma 6, Redis + BullMQ (separate
worker), Better Auth (maintained; email/password, no hand-written password handling),
Docker Compose (postgres+redis) for local dev.

## File structure
```
prisma/schema.prisma        all models (below)
src/app/                    pages: /, /login, /signup, /dashboard; api/auth, api/workspaces
src/lib/auth.ts             Better Auth server config (Prisma adapter)
src/lib/auth-client.ts      browser auth client
src/lib/db.ts               Prisma singleton
src/lib/workspaces.ts       workspace-scoped queries + permission checks
src/lib/crypto.ts           AES-256-GCM token encryption (TOKEN_ENCRYPTION_KEY)
src/lib/connectors/types.ts SourceConnector / DestinationConnector interface
src/lib/connectors/mock.ts  Mock Google/Zoho connectors (LABELED mock, Phase 2 replaces)
src/lib/sync/hash.ts        canonical row hashing + change detection (idempotency core)
src/lib/queue.ts            BullMQ queue (sync-runs)
src/worker/index.ts         separate worker process (stub processor, Phase 3 engine)
tests/                      isolation, crypto, hash tests (vitest)
docker-compose.yml, .env.example
```

## Schema (see prisma/schema.prisma)
Better Auth: User, Session, Account, Verification.
App: Workspace, Membership(role OWNER/ADMIN/MEMBER), Connection(provider GOOGLE/ZOHO,
encrypted tokens, zohoDomain for regional DCs, scopes, status), Sync(source/dest
connection, spreadsheetId/tab, zohoModule, uniqueKeyField, scheduleCron, status),
FieldMapping(syncId, sourceColumn, destField, transform), SyncRun(status, counts,
trigger), RowResult(runId, rowIndex, uniqueKey, status, error), RecordLink(syncId,
uniqueKey, destRecordId, rowHash) — RecordLink+hash give idempotent upserts, no dupes,
only changed rows sent, never delete.

## Phases
1 Foundation (this) · 2 Google/Zoho OAuth (check official docs first) · 3 Sync UI/engine ·
4 Reliability/history/alerts · 5 Launch. Stop after each phase for approval.

## Phase 2 (Connections) — done, awaiting approval
Google OAuth (drive.file only) + Zoho OAuth (contacts/leads CREATE/UPDATE/READ
+ settings READ, regional DCs, api_domain stored), signed state CSRF,
encrypted tokens, refresh-on-expiry, revoke+delete on disconnect, mock mode
when credentials absent (labeled in UI), connections page per workspace.
Setup steps: see README.md.
