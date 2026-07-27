# LEAVS Operations Guide

## First boot

1. Copy `.env.example` → `.env` and set strong secrets (never commit `.env`).
2. Start Redis (queue only): `docker compose up -d redis`  
   Postgres: prefer **Vercel Neon** (`DATABASE_URL` pooled + `DATABASE_URL_UNPOOLED` direct). Local Docker Postgres is optional for offline work only.
3. `pnpm install && pnpm --filter @leavs/contracts build`
4. Apply schema: `pnpm db:migrate` (or `pnpm db:migrate:dev` when changing schema). Avoid `db:push` on shared/staging DBs.
5. `pnpm dev` (web + worker)

### Seed admin

Seed runs on login only when **both** `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` are set.  
Omit `SEED_*` in production; do not document default passwords.

### E2E

See [`docs/E2E.md`](E2E.md) — `pnpm e2e` for the inert-fixture API path.

### Mobile / PWA

See [`docs/MOBILE.md`](MOBILE.md). Installable PWA caches the **app shell** only; live dashboard data requires network. Set `SUPPORT_EMAIL` for privacy/terms contact links.

### Vercel production notes

- Web deploys on Vercel; the BullMQ **worker is not** a Vercel serverless process.
- If `REDIS_URL` is unreachable from Vercel (e.g. still `localhost`) or `INLINE_NOTIFICATIONS=1`, notification delivery runs **inline** in the web app (signed webhooks still work). Enrichment is skipped until a hosted Redis + worker are connected.
- Preferred: Marketplace Redis / Upstash (`rediss://…`) + a long-lived worker (`pnpm dev:worker` or Docker) sharing the same `REDIS_URL`.
- Health: `GET /api/health` reports `db`, `redis` (`ok`|`skipped`|`error`), and `notifications` mode.

## Pair a WordPress site

1. Dashboard → Sites → Create site → Issue pairing code
2. On the WordPress host:
   ```bash
   wp leavs pair --code=<CODE> --url=https://your-control-plane
   ```
3. Prefer moving credentials into `wp-config.php`:
   ```php
   define('LEAVS_CONTROL_PLANE_URL', 'https://...');
   define('LEAVS_SITE_ID', '...');
   define('LEAVS_SITE_SECRET', '...');
   ```
4. Start with `operationalMode: report_only` until pilot review is done.

## Pilot quarantine flow

1. Keep site in **report_only** until findings look sane.
2. Switch operational mode to **normal** when ready for remediation.
3. On a finding: enter reason; for core/plugin/theme paths complete **both** step-up checkboxes.
4. Agent applies quarantine with hash recheck (TOCTOU).
5. On **conflict** (hash drift): UI shows expected vs actual hash + note — use **Rescan**. Do not silent-overwrite; re-approve only after a new finding.

## Pilot policy

- Report-only first on internal sites.
- No auto quarantine.
- Quarantine requires analyst+ + reason; core/plugin/theme need double confirmation.
- `viewer` / `readonly` cannot quarantine, restore, pair, or create sites.
- Provider mode default `disabled`; enable `community`/`commercial` only with license compliance.

## Notifications (webhooks / email)

Dashboard → **Settings** (owner/admin):

1. Add an **HTTPS** webhook URL and select events (`finding_high_risk`, `quarantine_applied`, `quarantine_conflict`, `scan_failed`, `agent_offline`).
2. Store the one-time signing secret securely.
3. **Test ping** sends a signed `test_ping` payload.

### Verify signature (receiver)

Canonical string (newline-separated):

```
LEAVS-NOTIFY-v1
{timestamp}
{nonce}
{sha256_hex(raw_body)}
{tenantId}
```

HMAC-SHA256 with the endpoint secret → hex; compare to `x-leavs-notify-signature` (constant-time). Also check timestamp window (~5 minutes).

Payloads never include snippets, site secrets, pairing codes, or operator emails.

### Email

Optional. If `RESEND_API_KEY` is set, email endpoints can send via Resend (`EMAIL_FROM` required for production).  
If neither Resend nor SMTP is configured, email delivery is **skipped** (fail closed) and audited as `notification.skipped_unconfigured`.

```bash
# optional
RESEND_API_KEY=
EMAIL_FROM=leavs@your-domain.example
# SMTP_* reserved; prefer Resend in v1
```

Worker must run continuously for enrichment **and** notification queues (`finding-enrichment`, `notifications`). Not suitable as a Vercel serverless-only process.

## Audit

- Dashboard → Audit: filter by action / actor type.
- Owner/admin: **Export CSV** (tenant-scoped; no JSON secret blobs).

## Alerts to watch

- Agent offline (heartbeat > 15 min)
- Queue growth / Redis down (work delays, data intact in Postgres)
- Repeated auth failures
- Circuit breaker open on providers
- Quarantine conflicts (hash drift)
- Notification delivery failures (`notification.failed` in audit)

## Retention

| Data | Days |
|------|------|
| Scan jobs / findings | 180 |
| Audit log | 365 |
| Redacted snippets | 30 |
| Quarantine after close | 30 (unless contract differs) |
