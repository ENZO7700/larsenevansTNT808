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
| Docs | `BLUEPRINT.md`, `PHASE1_SCANNER.md`, `THREAT_MODEL.md`, `docs/BLUEPRINT_CLOUD_SOURCES.md` | Produktový blueprint, threat model, multi-source |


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
docker compose up -d postgres redis
```

### 3. Node packages

```bash
pnpm install
pnpm db:push
pnpm dev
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
pnpm agent:lint
pnpm agent:test
pnpm docker:up      # full stack
```

CI details (required checks, local parity): [`docs/CI.md`](docs/CI.md).

Multi-source / iCloud blueprint: [`docs/BLUEPRINT_CLOUD_SOURCES.md`](docs/BLUEPRINT_CLOUD_SOURCES.md).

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
