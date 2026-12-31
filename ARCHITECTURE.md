# SheetDost architecture

SheetDost syncs contacts/leads one way from Google Sheets to Zoho CRM.
This document is the map for changing it safely: where code lives, what may
depend on what, how to add a connector or feature, how it scales, and where
to look first when something breaks. Deployment lives in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md); the original build plan is
[PLAN.md](PLAN.md) (historical — paths there predate this layout).

## Layout

```
src/
  app/                    Next.js routes only — pages + API route handlers.
    page.tsx              Landing page.
    login/ signup/        Auth pages.
    privacy/ terms/       Legal drafts.
    dashboard/            Signed-in UI, grouped by feature:
      [workspaceId]/connections/   connect/disconnect apps
      [workspaceId]/syncs/         create/edit/run syncs (client.tsx = UI)
      [workspaceId]/runs/          run history + run detail
    api/                  Thin handlers: auth check → call a lib service →
                          JSON. No business logic here.
  lib/                    All business logic, grouped by module (below).
  worker/index.ts         BullMQ worker process (npm run worker). Separate
                          from the web process; runs sync jobs + schedules.
  middleware.ts           Security headers + auth rate limiting.
prisma/schema.prisma      Data model. prisma/migrations/ — never edit an
                          applied migration; add a new one.
tests/                    Vitest, mirroring src/lib modules:
                          auth/ oauth/ platform/ runs/ sync/ workspaces/
scripts/backup.sh         Database backup helper.
docs/                     Deployment guide + screenshots.
```

### `src/lib` modules

| Module | Owns | Key files |
| --- | --- | --- |
| `auth/` | Sign-in/up, sessions, signup email rules | `server.ts` (Better Auth config), `client.ts` (browser), `session.ts` (request → user id), `email-validation.ts`, `email-dns.ts` (MX check) |
| `workspaces/` | Multi-tenancy: membership, roles, onboarding | `service.ts` (workspace CRUD + `requireMembership`/`hasRole`), `onboarding.ts` |
| `connectors/` | Talking to external apps | `types.ts` (the interface), `factory.ts` (real vs mock), `google-sheets.ts`, `zoho-crm.ts`, `mock.ts` (labelled demo connectors), `connections.ts` (stored connection + encrypted token lifecycle) |
| `oauth/` | OAuth handshakes only (no data sync) | `config.ts` (scopes, mock-mode detection), `google.ts`, `zoho.ts` (incl. regional DC validation), `state.ts` (signed CSRF state) |
| `sync/` | The sync itself | `engine.ts` (plan/dry-run/execute, pure logic), `hash.ts` (row hashing/change detection), `retry.ts` (backoff), `service.ts` (DB orchestration: create sync, start run, execute run, schedules) |
| `runs/` | Run outcomes | `errors.ts` (plain-language errors), `reliability.ts` (retry-failed selection, stuck-run detection), `alerts.ts` (email alerts) |
| `platform/` | Cross-cutting infrastructure | `db.ts` (Prisma singleton), `crypto.ts` (AES-256-GCM token encryption), `queue.ts` (BullMQ/Redis), `logger.ts` (structured logs + redaction + error webhook), `health.ts`, `rate-limit.ts` |

## Dependency rules (keep these, scaling stays easy)

1. `src/app` and `src/worker` are entry points. They call `src/lib`;
   `src/lib` never imports from `src/app`.
2. `sync/engine.ts` is pure: it depends only on `connectors/types.ts` and
   `sync/retry.ts` — no DB, no queue, no HTTP. That is why it is fully
   unit-tested with mocks. Keep it that way; DB/queue orchestration belongs
   in `sync/service.ts`.
3. Connectors implement `types.ts` and know nothing about workspaces,
   Prisma models, or the engine's internals. `factory.ts` is the only place
   that decides real vs mock.
4. Every DB query that touches tenant data is scoped by `workspaceId` and
   gated by `requireMembership` (`workspaces/service.ts`). New queries must
   do both — see `tests/workspaces/workspaces.test.ts`.
5. Secrets come from environment variables only (`.env.example` lists them).
   OAuth tokens are encrypted via `platform/crypto.ts` before storage and
   must never be logged; `platform/logger.ts` redacts known-sensitive keys.
6. One module = one folder under `src/lib`, tests mirrored under `tests/`.
   If a file needs a second concern, it probably belongs in another module.

## Data flow (one sync run)

```
UI/API ── startRun (sync/service.ts) ──► BullMQ queue (platform/queue.ts)
                                              │
worker/index.ts ── executeRun (sync/service.ts)
   ├─ factory.ts builds source + destination connectors (real or mock)
   ├─ engine.ts planSync: map columns, validate rows, hash each row,
   │    compare with stored RecordLink hashes → create / update / skip
   ├─ engine.ts executePlan: batch upsert (≤100/call) with retry.ts backoff
   └─ persist SyncRun + RowResult + RecordLink; runs/alerts.ts emails
      owners/admins once if the run FAILED or was PARTIAL
```

Invariants the engine guarantees (tests in `tests/sync/`): re-runs never
duplicate (unique key + stored record link + row hash), unchanged rows are
skipped, blank cells don't overwrite by default, CRM records are never
deleted, one bad row fails alone, one active run per sync.

## Adding a connector (new source or destination)

1. Implement `SourceConnector` or `DestinationConnector` from
   `src/lib/connectors/types.ts` in a new file, e.g.
   `src/lib/connectors/hubspot-crm.ts`. Respect the provider's batch size
   and rate limits; throw `HttpError` from `sync/retry.ts` for 429/5xx so
   backoff works.
2. Add a labelled mock in `src/lib/connectors/mock.ts` so the flow works
   without credentials.
3. Wire it in `src/lib/connectors/factory.ts` (real when credentials exist,
   mock otherwise).
4. OAuth: add `src/lib/oauth/<provider>.ts` (auth URL, code exchange,
   refresh, revoke), scopes + env vars in `oauth/config.ts` and
   `.env.example`, and connect/callback/disconnect handling under
   `src/app/api/connections/[provider]/`. Request the narrowest scopes;
   store any regional/API domain the provider returns, allowlist-validated
   (see `oauth/zoho.ts`).
5. Token storage/refresh/disconnect goes through
   `connectors/connections.ts` — don't hand-roll encryption.
6. Surface it in the connections UI
   (`src/app/dashboard/[workspaceId]/connections/`) and the catalog route
   if it adds pickable objects.
7. Tests: connector parsing/mapping in `tests/sync/engine.test.ts` style,
   OAuth URL/state in `tests/oauth/`. Verify against the provider's current
   official docs — don't guess endpoints, scopes, or limits.

## Adding a feature

- Business logic → the owning `src/lib/<module>/` (new folder if it's a new
  concern). Route handlers in `src/app/api/` stay thin: session check,
  membership check, call service, return JSON.
- Schema change → edit `prisma/schema.prisma`, run `npm run db:migrate`,
  commit the generated migration. Scope new tenant tables by `workspaceId`.
- Background work → enqueue via `platform/queue.ts`, process in
  `src/worker/index.ts`; keep jobs idempotent (a job may run twice).
- UI → `src/app/dashboard/[workspaceId]/<feature>/` with `page.tsx` (server)
  + `client.tsx` (interactive) when needed, matching syncs/runs.
- Tests → mirror the module under `tests/<module>/`. Run `npm test`,
  `npm run lint`, `npm run build` before committing.

## Scaling notes

- **Web and worker scale separately.** The Next.js app is stateless; run
  more replicas behind a load balancer. Run more `npm run worker` processes
  to drain the BullMQ queue faster — the one-active-run-per-sync guard in
  `sync/service.ts` keeps concurrent workers safe.
- **Bottlenecks in order:** provider API rate limits (handled by batching +
  backoff in `sync/retry.ts`), Postgres (add indexes on `workspaceId` +
  foreign keys as tables grow; `RecordLink` and `RowResult` grow fastest),
  then Redis (queue only; small payloads — ids, not row data).
- **Rate limiting** (`platform/rate-limit.ts`, used in `middleware.ts`) is
  in-memory per process: fine for one instance, move it to Redis before
  running multiple web replicas.
- **Schedules** are BullMQ repeatable jobs (`sync/service.ts`); they survive
  worker restarts via Redis. Keep Redis persistent in production.
- **Token encryption key** (`TOKEN_ENCRYPTION_KEY`) must be identical across
  web/worker and backed up separately — rotating it invalidates stored
  tokens and forces users to reconnect.

## Troubleshooting

Start with `GET /api/health` (deep DB + Redis check, `platform/health.ts`)
and the structured logs (`platform/logger.ts`; set `ERROR_WEBHOOK_URL` to
get sanitized error posts). Never paste tokens or full customer rows into
bug reports — logs already redact them.

| Symptom | Check first |
| --- | --- |
| App 500s on dashboard/login | `DATABASE_URL` reachable? Migrations applied (`npm run db:migrate`)? `/api/health` says which dependency is down. |
| Sync stuck QUEUED | Worker running (`npm run worker`)? `REDIS_URL` same for web and worker? |
| Sync stuck RUNNING | Stuck-run sweep marks it failed after `RUN_TIMEOUT_MINUTES` (default 30) — see `runs/reliability.ts`. Check worker logs for the run id. |
| "Mock mode" badge / demo data | Google/Zoho env vars missing — `oauth/config.ts` `isMockMode`. Fill credentials from `.env.example`. |
| OAuth connect fails / redirect mismatch | Redirect URI in Google Cloud / Zoho console must exactly match `BETTER_AUTH_URL` + `/api/connections/<provider>/callback`. Zoho: correct regional accounts server (`ZOHO_ACCOUNTS_URL`). |
| Connection suddenly expired | Refresh token revoked/expired — user reconnects from the connections page; token lifecycle is in `connectors/connections.ts`. |
| Duplicates in CRM | Unique key choice + `RecordLink` rows for the sync; engine logic in `sync/engine.ts`, hashing in `sync/hash.ts`. Reproduce with `tests/sync/engine.test.ts`. |
| Rows failing one by one | Run detail page shows plain-language reason per row (`runs/errors.ts`); retry-failed re-runs only those keys. |
| No alert emails | `SMTP_*` env set? Absent = labelled mock/log transport (`runs/alerts.ts`). Alerts fire once per FAILED/PARTIAL run, owners/admins only, toggles per sync/workspace. |
| Signup rejects a real email | `auth/email-validation.ts` (format/blocklist) then `auth/email-dns.ts` (MX). `EMAIL_DNS_CHECK=false` is for offline dev only. |
| Prisma client errors after pull | `npm run db:generate`, then `npm run db:migrate`. |
| Health 500 but pages load | One of DB/Redis is down — response body names it (`platform/health.ts`). |

Useful commands: `npm test` (64 tests), `npm run lint`,
`npm run typecheck`, `npm run build`, `docker compose up -d` (local
Postgres + Redis, localhost only), `scripts/backup.sh`.
