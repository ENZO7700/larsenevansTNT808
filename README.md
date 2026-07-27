# LEAVS — Larsen Evans Remote Antivirus

[![CI](https://github.com/ENZO7700/larsenevansTNT808/actions/workflows/ci.yml/badge.svg)](https://github.com/ENZO7700/larsenevansTNT808/actions/workflows/ci.yml)

Centrálne riadený bezpečnostný systém pre WordPress fleety.

**Zásada:** deterministická detekcia rozhoduje · AI vysvetľuje · človek schvaľuje zásah.

## Architektúra

| Komponent | Cesta | Popis |
|-----------|-------|--------|
| Control plane | `apps/web` | Next.js App Router, dashboard, API, HMAC agent endpoints |
| Worker | `apps/worker` | BullMQ enrichment, threat-intel, Mistral triáž |
| Contracts | `packages/contracts` | Zdieľané Zod schémy a typy |
| WordPress agent | `agents/wordpress` | PHP 8.2+ plugin, scanner, WP-CLI |
| Docs | `BLUEPRINT.md`, `PHASE1_SCANNER.md`, `THREAT_MODEL.md` | Produktový blueprint a threat model |

## Rýchly štart (dev)

### Predpoklady

- Node.js 20+
- pnpm 11+
- PHP 8.2+ a Composer
- Docker (pre Postgres/Redis) alebo lokálne služby

### 1. Env

```bash
cp .env.example .env
# uprav SESSION_SECRET, ENCRYPTION_MASTER_KEY, DATABASE_URL, REDIS_URL
```

### 2. Infra

```bash
docker compose up -d redis
# Postgres: prefer Vercel Neon (DATABASE_URL + DATABASE_URL_UNPOOLED). Local Docker Postgres is optional.
```

### 3. Node packages

```bash
pnpm install
pnpm --filter @leavs/contracts build
pnpm db:migrate          # apply migrations (Neon / shared DB)
# pnpm db:migrate:dev    # when creating new migrations locally
# Avoid pnpm db:push on shared/staging Neon
pnpm dev                 # web + worker
```

- Web: http://localhost:3000  
- Health: http://localhost:3000/api/health  

### 4. WordPress agent

```bash
cd agents/wordpress
composer install
composer test
```

Inštalácia pluginu do WordPressu (symlink alebo kópia `agents/wordpress` do `wp-content/plugins/leavs-agent`).

```bash
wp leavs pair --code=<one-time-code>
wp leavs doctor
wp leavs scan start --profile=standard
```

## Skripty

```bash
pnpm build          # build all
pnpm typecheck
pnpm lint
pnpm test
pnpm e2e            # API E2E dev path (see docs/E2E.md)
pnpm agent:lint
pnpm agent:test
pnpm docker:up      # full stack
```

CI details (required checks, local parity): [`docs/CI.md`](docs/CI.md).  
E2E / manual checklist: [`docs/E2E.md`](docs/E2E.md).  
Mobile / PWA install: [`docs/MOBILE.md`](docs/MOBILE.md).

## Bezpečnostné invarianty (skrátene)

- Agent len outbound HTTPS + HMAC; žiadny remote shell / clean endpoint.
- Tenant ID vždy z auth kontextu.
- Mistral bez mutačných toolov; `needs_human_review` vždy true.
- Karanténa len po manuálnom schválení + hash recheck.
- `unavailable` / `not_checked` ≠ clean.
- Redis nie je zdroj pravdy.

## Licencie threat-intel

Režimy providerov: `disabled` | `community` | `commercial`.  
VT public non-komerčne; produkcia vyžaduje commercial/premium-ready konfiguráciu.

## Roadmapa

Pozri `BLUEPRINT.md` §12. V2: Rust engine, Tauri, sandbox — bez rozšírenia práv WP agenta.
