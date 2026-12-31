# SheetDost
One-way Google Sheets → Zoho CRM sync for small businesses: connect Google,
connect Zoho, map columns, preview, run, schedule, view history. Idempotent
(re-runs update, never duplicate), only new/changed rows sent, blanks never
overwrite by default, CRM records are never deleted.

## Architecture
Next.js + TypeScript + Tailwind · PostgreSQL + Prisma · Redis + BullMQ with a
separate worker process (`npm run worker`) · Better Auth (email/password) ·
connector interface (`src/lib/connectors/`) so new integrations don't touch the
sync engine (`src/lib/sync/engine.ts`). OAuth tokens AES-256-GCM encrypted at
rest; Zoho regional data centers stored per connection. Deployment, backups
and monitoring: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Plan/schema: PLAN.md.

## Run locally
docker compose up -d && npm install && npm run db:migrate && npm run dev
Without Google/Zoho credentials the app runs in labeled **mock mode**.

## Google Cloud setup (manual, ~10 min)
1. console.cloud.google.com → new project "SheetDost".
2. APIs & Services → Enable **Google Sheets API** and **Google Drive API**
   (Drive API needed for Picker in Phase 3).
3. Google Auth Platform → Branding: app name, support email.
   Audience: External. Add yourself as test user while in Testing.
4. Data Access → add scope `https://www.googleapis.com/auth/drive.file`
   only (non-sensitive; user picks the sheet with Picker).
5. Clients → Create Client → Web application. Authorized redirect URI:
   `http://localhost:3000/api/connections/google/callback`
   (add production URL later, exact match required).
6. Put Client ID/Secret in `.env` as GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.
Docs: developers.google.com/workspace/sheets/api/scopes,
developers.google.com/identity/protocols/oauth2/web-server

## Zoho setup (manual, ~10 min)
1. api-console.zoho.com (use your DC: .in for India) → Add Client →
   **Server-based Applications**.
2. Homepage URL `http://localhost:3000`, Authorized Redirect URI:
   `http://localhost:3000/api/connections/zoho/callback`
3. Enable **Multi-DC** if users may be in other regions (each DC has its
   own client secret — note it).
4. Put Client ID/Secret in `.env` as ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET,
   set ZOHO_ACCOUNTS_URL to your DC (e.g. https://accounts.zoho.in).
Scopes requested: ZohoCRM.modules.contacts/leads CREATE,UPDATE,READ +
settings.fields/modules READ (no DELETE).
Docs: zoho.com/crm/developer/docs/api/v8/scopes.html,
zoho.com/crm/developer/docs/api/v7/access-refresh.html

## Secrets
BETTER_AUTH_SECRET, OAUTH_STATE_SECRET: `openssl rand -base64 32`
TOKEN_ENCRYPTION_KEY: `openssl rand -base64 32` (AES-256-GCM token storage)

## Phase 3 sync flow
Dashboard -> workspace -> Syncs -> create sync -> paste sheet URL (or mock
sheet) -> tab -> Zoho module (Contacts/Leads) -> map columns -> unique key
-> Preview (dry run, no writes) -> Run now (needs `npm run worker` +
Redis) -> optional schedule (hourly/6h/daily/weekly, BullMQ repeatable).
Engine: idempotent via RecordLink+hash, only new/changed rows sent, blanks
don't overwrite by default, never deletes, batch upsert max 100, backoff
on 429/5xx respecting Retry-After, one active run per sync.
Google Picker: enable Picker API, create API key, set
NEXT_PUBLIC_GOOGLE_PICKER_API_KEY + NEXT_PUBLIC_GOOGLE_PICKER_APP_ID
(Cloud project number) in .env; paste-URL fallback works without it, but
drive.file only grants access to files opened via Picker, so real sheets
need Picker (or the file shared/opened with the app).
Docs: developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/get,
zoho.com/crm/developer/docs/api/v8/upsert-records.html,
zoho.com/crm/developer/docs/api/v8/api-limits.html

## Phase 4 reliability
Dashboard -> workspace -> Run history (all syncs, filter by status; per-sync
history from Syncs page). Run detail shows row results (sheet row, unique key,
plain-language fix-it message; never full customer records), failed-only
filter, live polling while queued/running, and Retry failed rows (new run
with only failed unique keys; idempotent, keyless failures explained).
Email alerts on FAILED/PARTIAL runs to workspace owners/admins, once per run,
toggle per sync ("Email me if a run fails") and per workspace (Run history
page). Set SMTP_HOST/SMTP_PORT/SMTP_SECURE/SMTP_USER/SMTP_PASS/SMTP_FROM in
.env for real mail; without them alerts use a labeled mock/log transport.
Stuck runs: QUEUED/RUNNING older than RUN_TIMEOUT_MINUTES (default 30) are
marked FAILED + alerted by worker sweep (5 min) and on history load; a run
also times out in the worker. Retry is safe: RecordLinks prevent duplicates.

## Phase 5 launch
Landing page, onboarding checklist on the dashboard (workspace → Google → Zoho
→ first sync → first run, with progress), empty states, draft /privacy and
/terms pages (lawyer review + placeholders before real users), security headers
+ auth rate limiting (20 attempts/5 min/IP, in-memory per instance),
`GET /api/health` deep DB+Redis check for uptime monitoring, structured JSON
logging with token/record redaction, optional ERROR_WEBHOOK_URL error hook,
Dockerfile + docker-compose.prod.yml + scripts/backup.sh (pg_dump cron).
