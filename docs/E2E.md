# E2E / integration (dev path)

API-level end-to-end path for LEAVS **without live malware**. Uses only inert PHP under
`agents/wordpress/tests/fixtures/`.

Security invariants stay in force: HMAC agent auth, tenant from session/HMAC context,
`report_only` by default, no auto quarantine, `needs_human_review: true` on triage fallback.

## One command

```bash
# From monorepo root — needs Neon/Postgres + SEED_* in .env
# Redis optional (enrichment runs inline if worker/queue unavailable)
pnpm e2e
```

Reuse an already running web (e.g. `pnpm dev:web` on :3000):

```bash
E2E_BASE_URL=http://127.0.0.1:3000 pnpm e2e
```

Custom port for spawned Next:

```bash
E2E_PORT=3100 pnpm e2e
```

## What it covers

1. Login with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (creates seed owner if missing)
2. Create site (`operationalMode: report_only`)
3. Issue pairing code
4. Mock agent: `POST /agent/v1/pair` → HMAC `GET /agent/v1/jobs/next` → events → findings/batch
5. Idempotency: duplicate job event + duplicate `clientFindingKey`
6. Tenant/HMAC isolation: wrong secret and unknown `siteId` → 401
7. Enrichment with `MISTRAL_API_KEY` empty → deterministic triage (`_meta.source: fallback`)
8. Finding API evidence + AI fallback fields
9. Finding detail UI HTML contains Evidence + human-review triage copy

## Required env

| Variable | Notes |
|----------|--------|
| `DATABASE_URL` | App DB (Neon pooled OK) |
| `DATABASE_URL_UNPOOLED` | Required by Prisma `directUrl` |
| `SESSION_SECRET` | ≥32 chars |
| `ENCRYPTION_MASTER_KEY` | ≥32 chars |
| `PUBLIC_BASE_URL` | Overridden to E2E base when spawning Next |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Required for E2E login |
| `REDIS_URL` | Optional daemon; enqueue failures are non-fatal |

Never commit `.env`. Production should omit `SEED_*` or use one-time bootstrap only.

## Manual checklist (`report_only`)

Use when validating a staging deploy by hand:

1. [ ] `/api/health` → `status: ok`, `db: ok`
2. [ ] Login as seed/operator (no default password in docs — use your vault)
3. [ ] Sites → Create → mode **report_only**
4. [ ] Issue pairing code; on a WP host (or mock): pair against control plane URL
5. [ ] Queue a **quick** scan; confirm agent pulls job (`jobs/next`)
6. [ ] Confirm findings appear; open detail → Evidence + AI triage (fallback OK if Mistral unset)
7. [ ] Confirm quarantine actions stay gated / unavailable for reckless auto paths
8. [ ] Confirm audit log entries for pair / scan / findings

## CI

Workflow `.github/workflows/e2e.yml` is **manual only** (`workflow_dispatch`) so default PR CI stays green without secrets/DB.

## Fixtures

Only these inert samples are referenced by the harness:

- `agents/wordpress/tests/fixtures/suspect/direct-eval.php`
- (available) `clean-plugin/clean-plugin.php` and other `suspect/*` for manual agent scans

Do not add live malware samples to the repo.
