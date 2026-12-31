# SheetDost deployment guide

## Architecture
- **web** — Next.js app (UI + API routes + OAuth callbacks)
- **worker** — separate process (`npm run worker`), BullMQ consumer; runs syncs,
  schedules, stuck-run sweep. Scale by running more workers.
- **PostgreSQL** — users, workspaces, encrypted tokens, syncs, run history
- **Redis** — BullMQ queue + repeatable schedules
- External: Google Sheets/Drive Picker, Zoho CRM (regional DC per account), SMTP

## Option A: single host with Docker (beta)
1. Server with Docker; domain pointing at it; TLS via Caddy/nginx in front of :3000.
2. Clone repo, create `.env` from `.env.example` with **production** values:
   - `DATABASE_URL=postgresql://sheetdost:<POSTGRES_PASSWORD>@postgres:5432/sheetdost`
   - `REDIS_URL=redis://redis:6379`
   - `BETTER_AUTH_URL=https://app.yourdomain` (exact public URL)
   - Fresh secrets: `BETTER_AUTH_SECRET`, `OAUTH_STATE_SECRET` (`openssl rand -hex 32`),
     `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`) — **back this key up separately;
     losing it makes stored OAuth tokens unrecoverable (users must reconnect).**
   - Google/Zoho client ID+secret, Picker key/app ID, SMTP settings.
3. `POSTGRES_PASSWORD=... docker compose -f docker-compose.prod.yml up -d --build`
   (web runs `prisma migrate deploy` on start).
4. Verify: `curl https://app.yourdomain/api/health` → `{"status":"ok",...}`,
   sign up, connect mock/real accounts, dry-run a sync.
5. Update OAuth redirect URIs in Google/Zoho consoles to the production domain.

## Option B: managed platforms
Web + worker as two services from the same repo/image (Railway/Render/Fly),
managed Postgres + Redis. Set the same env vars; run `npx prisma migrate deploy`
as a release/pre-deploy command; worker command `npm run worker`.
Note: auth rate limiting is in-memory per web instance — fine for one instance;
move it to Redis before scaling web horizontally.

## Backups & restore
- Nightly: `scripts/backup.sh` via cron (pg_dump custom format, 14-day rotation),
  then copy `backups/` off-host (S3/rclone). Managed Postgres: enable PITR instead.
- Restore (test monthly on a scratch DB):
  `docker compose -f docker-compose.prod.yml exec -T postgres pg_restore -U sheetdost -d sheetdost --clean < backups/sheetdost-<stamp>.dump`
- Redis loss is survivable: queued jobs are lost, schedules re-register when a sync
  is saved; stuck runs are swept to FAILED and can be retried safely (idempotent).

## Monitoring
- Uptime: poll `GET /api/health` (deep DB+Redis check; 503 when degraded).
- Logs: structured JSON (stdout), tokens/records redacted — ship to your log host.
- Errors: set `ERROR_WEBHOOK_URL` to receive sanitized error JSON (Slack/Discord/
  custom collector), or wire Sentry in `src/lib/platform/logger.ts#reportError`.
- Failed sync runs already email workspace owners/admins (SMTP env).

## Security checklist before real users
- [ ] HTTPS everywhere; secrets only in env/secret manager, rotated from dev values
- [ ] Google OAuth consent screen verified if leaving Testing (drive.file is
      non-sensitive, which keeps verification light)
- [ ] Privacy/terms drafts reviewed by a lawyer, placeholders filled
- [ ] Postgres/Redis not publicly reachable; backups tested with a real restore
- [ ] TOKEN_ENCRYPTION_KEY backed up separately from DB backups
