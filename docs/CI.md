# CI

Continuous integration for LEAVS. Security model is unchanged — CI uses **dummy** env only.

## Required checks

GitHub Actions workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

| Check (job name) | What it runs |
|------------------|--------------|
| **Node (contracts + web + worker)** | `pnpm install --frozen-lockfile`, secret scan, contracts build + `prisma generate`, typecheck, lint, test, build |
| **WordPress agent (PHP)** | `composer install`, `composer lint`, `composer test` (audit is advisory) |

On PRs and pushes to `main` / `master` / `develop`, both jobs must be green.

Recommended branch protection (Settings → Branches → Require status checks):

1. `Node (contracts + web + worker)`
2. `WordPress agent (PHP)`

## Dummy env (build without real secrets)

CI injects placeholders — **never** commit `.env`:

| Variable | CI value purpose |
|----------|------------------|
| `DATABASE_URL` | Dummy Postgres URL (no live DB required for `prisma generate` / Next build) |
| `REDIS_URL` | Dummy Redis URL |
| `SESSION_SECRET` | ≥32 chars dummy |
| `ENCRYPTION_MASTER_KEY` | 64-char hex dummy |
| `PUBLIC_BASE_URL` | `http://localhost:3000` |
| `MISTRAL_*` / `THREAT_INTEL_MODE` | Empty / `disabled` |

## Local commands (same as CI)

From monorepo root:

```bash
# Node — mirrors the Node job
pnpm install --frozen-lockfile
pnpm typecheck          # builds contracts + prisma generate, then tsc
pnpm test
pnpm build              # same prepare + package builds

# Optional individually:
pnpm prepare:ci         # contracts build + prisma generate (no DB)
pnpm lint

# WordPress agent — mirrors the agent job
pnpm agent:lint
pnpm agent:test
# or:
cd agents/wordpress && composer install && composer lint && composer test
```

DoD smoke:

```bash
pnpm typecheck && pnpm test
pnpm agent:test
```

## Notes

- Lockfile: always commit `pnpm-lock.yaml`; CI uses `--frozen-lockfile`.
- `allowBuilds` in `pnpm-workspace.yaml` allows required native/postinstall scripts (`prisma`, `sharp`, …) so install does not fail with `ERR_PNPM_IGNORED_BUILDS` (pnpm 11).
- Agent lint skips `tests/fixtures/**` (intentionally invalid PHP such as `malformed.php`).
- Prisma Client is generated from schema only — no migrate/push against a real database in CI.
- `apps/web` hardening DB tests skip when `CI=true` unless `RUN_DB_TESTS=1` (dummy `DATABASE_URL` alone is not a live DB).
