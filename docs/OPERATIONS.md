# LEAVS Operations Guide

## First boot

1. Copy `.env.example` → `.env` and set strong secrets.
2. Start Postgres + Redis: `docker compose up -d postgres redis`
3. `pnpm install && pnpm --filter @leavs/contracts build`
4. `pnpm db:push` (or `pnpm db:migrate` after creating migrations)
5. `pnpm dev` (web + worker)

Seed admin is created on first login attempt when `SEED_ADMIN_*` are set.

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

## Pilot policy

- Report-only first on internal sites.
- No auto quarantine.
- Quarantine requires analyst/admin + reason; core/plugin paths need double confirmation.
- Provider mode default `disabled`; enable `community`/`commercial` only with license compliance.

## Alerts to watch

- Agent offline (heartbeat > 15 min)
- Queue growth / Redis down (work delays, data intact in Postgres)
- Repeated auth failures
- Circuit breaker open on providers
- Quarantine conflicts (hash drift)

## Retention

| Data | Days |
|------|------|
| Scan jobs / findings | 180 |
| Audit log | 365 |
| Redacted snippets | 30 |
| Quarantine after close | 30 (unless contract differs) |
