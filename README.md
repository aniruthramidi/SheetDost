# SheetDost

**Your Google Sheet leads, in Zoho CRM — automatically, without duplicates.**

SheetDost is a one-way sync tool for small businesses: connect Google,
connect Zoho, map your sheet columns to CRM fields, preview, run, and
schedule. Re-runs update existing records instead of creating duplicates,
only new or changed rows are sent, blank cells never overwrite CRM values
by default, and CRM records are never deleted.

> **Status (honest):** the sync engine is built and verified against
> labelled mock Google/Zoho connectors (see [Demo results](#demo-results)).
> A live end-to-end run against real Google and Zoho accounts is still
> pending credentials — the real connector code is in place behind the
> same interface, but it has not been exercised against production APIs yet.

![SheetDost landing page](docs/screenshots/landing.png)

| Login | Sign up |
| --- | --- |
| ![Login](docs/screenshots/login.png) | ![Sign up](docs/screenshots/signup.png) |

![Interactive onboarding demo](docs/screenshots/demo.png)

## Features

- **Guided flow** — sign up → create workspace → connect Google → connect
  Zoho → pick spreadsheet and tab → pick Zoho module (Contacts/Leads) →
  map columns → choose unique key → preview (dry run) → run → schedule →
  run history.
- **Idempotent sync** — a stored record link + per-row hash per sheet row,
  so re-running a sync updates records and never creates duplicates.
- **Only what changed** — unchanged rows are skipped; blank cells do not
  overwrite CRM values (toggleable).
- **Never deletes** — records removed from the sheet stay in the CRM.
- **Per-row safety** — rows are validated before sending; one bad row
  (e.g. missing unique key) fails alone and does not stop the run.
- **Resilient** — batch upsert (max 100 records/call), exponential backoff
  with jitter on 429/5xx respecting `Retry-After`, one active run per sync,
  stuck-run timeout and sweep, retry-failed-rows.
- **Schedules** — hourly / 6-hourly / daily / weekly via BullMQ repeatable jobs.
- **Run history** — per-workspace and per-sync history, row-level results
  in plain language (unique key + fix-it message only, never full customer
  records), live polling while a run is queued/running.
- **Email alerts** — on FAILED/PARTIAL runs only, once per run, to workspace
  owners/admins; toggle per sync and per workspace.
- **Multi-tenant** — every query scoped by workspace, membership roles
  (owner/admin/member), disconnect + workspace data deletion.
- **Security** — OAuth tokens AES-256-GCM encrypted at rest, narrowest
  OAuth scopes, signed expiring OAuth state, strict signup email validation
  (format + disposable-domain blocklist + DNS MX check), security headers,
  auth rate limiting, structured logs with token/record redaction.
- **Mock mode** — without Google/Zoho credentials the app runs against
  clearly labelled mock connectors, so the full flow can be tried offline.

## Demo results

Verified 2026-12-31 with mock Google Sheet → real sync engine → mock Zoho.
Sheet of 6 rows: 4 valid, 1 with a blank email, 1 duplicate email.

| Run | Result |
| --- | --- |
| 1st sync | **4 created**, 2 failed (missing unique key; duplicate unique key) — bad rows did not stop the rest |
| Re-run same sheet | **0 created**, 4 unchanged/skipped, Zoho still holds exactly 4 records — zero duplicates |
| Edit a phone, blank a company | **2 updated**, 2 unchanged; the blank cell did **not** overwrite the existing company value |

Test suite: **78/78 passing** (sync engine, workspace isolation, token
encryption, email validation, plain-language errors, sheet parsing).
Landing and login pages verified serving with SheetDost branding.

## Architecture

```
Browser ── Next.js 15 (App Router, TypeScript, Tailwind 4)
              │  Better Auth (email/password)
              ├── PostgreSQL + Prisma 6   (workspaces, connections, syncs,
              │                            runs, row results, record links)
              └── Redis + BullMQ ── worker process (npm run worker)
                                      │
                        connector interface (src/lib/connectors/)
                        ├── Google Sheets connector (real + mock)
                        └── Zoho CRM connector    (real + mock, regional DCs)
Sync engine: src/lib/sync/engine.ts
```

- Connector interface keeps integrations decoupled from the sync engine,
  so new sources/destinations can be added without rewriting sync logic.
- Zoho regional data centres (`.com`, `.in`, `.eu`, …): the `api_domain`
  returned for each account is stored and used for that connection.
- Module map, dependency rules, how to add a connector/feature, scaling
  and troubleshooting: [ARCHITECTURE.md](ARCHITECTURE.md).
- Deployment, backups, monitoring: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
  Original plan/schema: [PLAN.md](PLAN.md).

## Project layout

Files are grouped by feature/module so the project stays easy to extend
and troubleshoot as it grows. Full rules, scaling notes and a
troubleshooting table: [ARCHITECTURE.md](ARCHITECTURE.md).

```
src/
  app/                  Next.js routes only (pages + thin API handlers)
    dashboard/[workspaceId]/
      connections/      connect/disconnect Google & Zoho
      syncs/            create/edit/run syncs
      runs/             run history + run detail
    api/                auth, connections, workspaces, health endpoints
  lib/                  all business logic, one folder per module
    auth/               Better Auth server/client, session, email validation
    workspaces/         multi-tenancy, membership/roles, onboarding
    connectors/         connector interface + Google Sheets / Zoho / mocks,
                        stored connections & encrypted tokens
    oauth/              Google/Zoho OAuth handshakes, signed state, scopes
    sync/               sync engine (pure), row hashing, retry, DB service
    runs/               plain-language errors, reliability, email alerts
    platform/           Prisma DB, token crypto, BullMQ queue, logger,
                        health check, rate limiting
  worker/index.ts       BullMQ worker process (npm run worker)
  middleware.ts         security headers + auth rate limiting
prisma/                 schema + migrations
tests/                  Vitest, mirroring src/lib modules
                        (auth/ connectors/ oauth/ platform/ runs/ sync/ workspaces/)
docs/                   deployment guide + screenshots
scripts/                backup.sh (DB backup), migrate.mjs (build-time migrations)
```

Rules of thumb: route handlers stay thin and call `src/lib` services;
`src/lib/sync/engine.ts` stays pure (no DB/queue) so it is fully
unit-tested with mock connectors; new integrations implement
`src/lib/connectors/types.ts` without touching sync logic; every tenant
query is scoped by `workspaceId` and membership-checked.

## Setup (local)

Prerequisites: Node 20+, Docker (for Postgres + Redis).

```bash
git clone https://github.com/aniruthramidi/SheetDost.git sheetdost
cd sheetdost
cp .env.example .env        # fill in the secrets below
docker compose up -d        # Postgres + Redis (localhost only)
npm install
npm run db:migrate
npm run dev                 # http://localhost:3000
npm run worker              # second terminal — runs sync jobs
```

Without Google/Zoho credentials the app runs in labelled **mock mode**:
sign up, create a workspace, connect the mock apps, and run a demo sync.

### Environment variables

See [`.env.example`](.env.example) for the full list. The important ones:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string (BullMQ) |
| `BETTER_AUTH_SECRET` | Auth secret — `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | App base URL, e.g. `http://localhost:3000` |
| `TOKEN_ENCRYPTION_KEY` | 32-byte base64 key for AES-256-GCM OAuth token storage — `openssl rand -base64 32`. **Back this up separately; losing it means reconnecting every account.** |
| `OAUTH_STATE_SECRET` | Signs OAuth state — `openssl rand -base64 32` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth client (absent = mock mode) |
| `NEXT_PUBLIC_GOOGLE_PICKER_API_KEY` / `NEXT_PUBLIC_GOOGLE_PICKER_APP_ID` | Google Picker (optional; paste-URL fallback works without) |
| `ZOHO_CLIENT_ID` / `ZOHO_CLIENT_SECRET` | Zoho OAuth client (absent = mock mode) |
| `ZOHO_ACCOUNTS_URL` | Your Zoho DC, e.g. `https://accounts.zoho.in` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Failure-alert email (absent = labelled mock/log transport) |
| `RUN_TIMEOUT_MINUTES` | Stuck-run timeout (default 30) |
| `ERROR_WEBHOOK_URL` | Optional sanitized error webhook |
| `EMAIL_DNS_CHECK` | Signup email DNS MX check (default `true`; `false` only for offline dev) |

Secrets live only in `.env` — never commit real values.

## Google Cloud setup (manual, ~10 min)

1. [console.cloud.google.com](https://console.cloud.google.com) → new project "SheetDost".
2. APIs & Services → enable **Google Sheets API**, **Google Drive API**,
   and **Google Picker API**.
3. Google Auth Platform → Branding: app name, support email.
   Audience: External. Add yourself as a test user while in Testing.
4. Data Access → add scope `https://www.googleapis.com/auth/drive.file`
   only (non-sensitive; the user picks the sheet with Picker, so SheetDost
   can only access files the user explicitly opens with it).
5. Clients → Create Client → Web application. Authorized redirect URI:
   `http://localhost:3000/api/connections/google/callback`
   (add the production URL later; exact match required).
6. Picker: create an API key, set `NEXT_PUBLIC_GOOGLE_PICKER_API_KEY` and
   `NEXT_PUBLIC_GOOGLE_PICKER_APP_ID` (Cloud project number) in `.env`.
   Paste-URL fallback works without Picker, but `drive.file` only grants
   access to files opened via Picker, so real sheets need it.
7. Put Client ID/Secret in `.env` as `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

Docs: [Sheets API scopes](https://developers.google.com/workspace/sheets/api/scopes) ·
[OAuth 2.0 for web server apps](https://developers.google.com/identity/protocols/oauth2/web-server)

## Zoho setup (manual, ~10 min)

1. [api-console.zoho.com](https://api-console.zoho.com) (use your DC —
   `.in` for India) → Add Client → **Server-based Applications**.
2. Homepage URL `http://localhost:3000`, Authorized Redirect URI:
   `http://localhost:3000/api/connections/zoho/callback`
3. Enable **Multi-DC** if users may be in other regions (each DC has its
   own client secret — note it).
4. Put Client ID/Secret in `.env` as `ZOHO_CLIENT_ID` / `ZOHO_CLIENT_SECRET`,
   and set `ZOHO_ACCOUNTS_URL` to your DC (e.g. `https://accounts.zoho.in`).

Scopes requested: Zoho CRM contacts/leads CREATE, UPDATE, READ +
settings fields/modules READ — no DELETE, no `modules.ALL`.

Docs: [Zoho CRM scopes](https://www.zoho.com/crm/developer/docs/api/v8/scopes.html) ·
[Upsert records](https://www.zoho.com/crm/developer/docs/api/v8/upsert-records.html) ·
[API limits](https://www.zoho.com/crm/developer/docs/api/v8/api-limits.html)

## Reliability details

- Run history: Dashboard → workspace → Run history (all syncs, filter by
  status; per-sync history from the Syncs page). Run detail shows row
  results with plain-language fix-it messages, a failed-only filter, and
  **Retry failed rows** (new run with only the failed unique keys;
  idempotent via record links, keyless failures explained).
- Email alerts fire on FAILED/PARTIAL runs to workspace owners/admins,
  once per run, with counts and a run link only.
- Stuck runs: QUEUED/RUNNING older than `RUN_TIMEOUT_MINUTES` (default 30)
  are marked FAILED and alerted by the worker sweep and on history load.
- `GET /api/health` does a deep DB + Redis check for uptime monitoring.
- Draft `/privacy` and `/terms` pages are included — lawyer review and
  placeholder replacement required before real users.

## Tests

```bash
npm test        # vitest — 78 tests
npm run lint
npm run typecheck
```

## Links

- Repository: https://github.com/aniruthramidi/SheetDost
- Deployment guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- Plan & schema: [PLAN.md](PLAN.md)

## Roadmap

- [ ] Live end-to-end verification with real Google + Zoho accounts
- [ ] Production deployment (HTTPS, production OAuth redirect URIs)
- [ ] Beta with 5–10 small-business users
- [ ] Billing (out of scope for beta)
- [ ] More connectors behind the same interface
