# Larsen Evans Remote Antivirus (LEAVS)

Produkčný blueprint v1.0 pre vzdialenú ochranu WordPress webov

**Stav dokumentu:** návrh určený na implementáciu  
**Primárny produkt:** komerčná správa bezpečnosti viacerých WordPress webov  
**Nasadenie:** self-hosted Docker Compose na spravovanom VPS  
**Základná zásada:** deterministická detekcia rozhoduje, AI vysvetľuje, človek schvaľuje zásah

## 1. Zhrnutie a hranice produktu

Larsen Evans Remote Antivirus je navrhnutý ako centrálne riadený bezpečnostný systém pre WordPress. Jeho úlohou je na viacerých klientskych weboch bezpečne spúšťať inkrementálne skeny, zbierať dôkazy o zmenách a podozrivom kóde, obohacovať nálezy dôveryhodnými reputačnými zdrojmi a pripraviť zrozumiteľnú triáž pre operátora.

Produkt nie je náhradou endpoint antivírusu, EDR ani plnohodnotného sandboxu. V prvej verzii nechráni kernel, nesleduje pamäť procesov a nespúšťa neznáme binárky.

V1 sa sústreďuje na reálny problém správcov WordPress fleetov: kompromitované pluginy a témy, webshell v uploads, zmenené súbory jadra, obfuskovaný PHP kód, nečakané administračné účty, škodlivé presmerovania, podozrivé URL a zmeny konfigurácie. Systém poskytne jednu konzolu, auditovateľné scan joby a bezpečnú manuálnu karanténu. Každý nález musí obsahovať reprodukovateľné dôkazy; samotné skóre ani text vygenerovaný modelom nie sú dôkazom.

**Základná zásada:** deterministická detekcia rozhoduje, AI vysvetľuje, človek schvaľuje zásah.

Natívny engine v Rust/Tauri, PE/ELF/Mach-O parser, emulátor a kernel ochrana patria do roadmapy v2. Nie sú podmienkou WordPress MVP.

## 2. Ciele, neciele a bezpečnostné invarianty

### Ciele v1

- Spravovať viac tenantov a webov bez miešania ich dát.
- Spúšťať manuálne a plánované inkrementálne alebo úplné skeny.
- Overovať integritu WordPress jadra a verejne distribuovaných pluginov.
- Analyzovať PHP a konfiguračné súbory bez ich vykonania.
- Korelovať SHA-256, URL, domény a IP adresy s povolenými threat-intel zdrojmi.
- Vysvetliť nález pomocou Mistralu bez odovzdania celého klientského súboru.
- Izolovať a obnoviť súbor až po schválení oprávneným človekom.
- Zachovať auditnú stopu od vytvorenia jobu po uzatvorenie incidentu.

### Neciele v1

- Automatické mazanie súborov, databázových záznamov alebo používateľov.
- Vzdialený shell, ľubovoľné príkazy, aktualizácie systému alebo „clean“ endpoint.
- Nahrávanie vzoriek do verejných sandboxov.
- Aktívne exploitovanie, testovanie RCE na produkcii alebo sťahovanie živého malvéru.
- Kernel driver, real-time Windows shield, sieťový IDS alebo sandbox spúšťajúci vzorky.
- Garancia, že absencia nálezu znamená bezpečný web.

### Invarianty

- Agent iniciuje všetku komunikáciu smerom von cez HTTPS.
- Control plane nikdy nepotrebuje verejný administrátský endpoint na klientskom WordPresse.
- Mistral nemá prístup k mutačným nástrojom.
- Externý provider nemôže sám spustiť zásah.
- Karanténa kontroluje cestu a aktuálny hash bezprostredne pred presunom.
- Tenant ID sa odvodzuje z autentifikácie, nie z dôvery vo vstupný JSON.
- Tajomstvá sa nevypisujú do logov, nálezov ani promptov.

## 3. Architektúra systému

V1 monorepo s jasnými hranicami:

- WordPress agent (PHP 8.2+) + WP-CLI, dávkové skenovanie
- Control plane (Next.js App Router, Strict TS, Tailwind, shadcn/ui)
- Worker (Node.js, BullMQ, Redis)
- PostgreSQL pre tenantov, používateľov, weby, joby, nálezy, dôkazy, verdicty, triáž, karanténu, audit log

```mermaid
flowchart LR
    U["Operátor v dashboarde"] --> CP["Next.js Control Plane"]
    CP --> PG[("PostgreSQL")]
    CP --> R[("Redis / BullMQ")]
    R --> W["Node.js Worker"]
    W --> M["Mistral API"]
    W --> TI["Threat-intel adaptéry"]

    A["WordPress Agent"] -->|"Outbound HTTPS + HMAC"| CP
    CP -->|"Job pri ďalšom pollingu"| A
    A --> FS["WordPress filesystem"]
    A --> CS["WordPress.org checksums"]
    A --> LC["Voliteľný ClamAV / YARA"]
    A -->|"Dávky nálezov"| CP

    U -->|"Manuálne schválenie"| CP
    CP -->|"Podpísaný quarantine job"| A
    A --> Q["Karanténa mimo web root"]
```

Docker Compose pre pilot obsahuje web, worker, postgres, redis a reverzný proxy terminujúci TLS.  
Redis nie je zdroj pravdy; strata queue neodcudzí autoritatívne záznamy.

## 4–13. Detailné špecifikácie

Pozri implementáciu v kóde a súvisiace dokumenty:

- `PHASE1_SCANNER.md` — lokálny scanner
- `THREAT_MODEL.md` — threat model Phase 0+
- `packages/contracts` — zdieľané API a dátové kontrakty
- `agents/wordpress` — WordPress agent
- `apps/web` — control plane
- `apps/worker` — enrichment a Mistral triáž

**Multi-source / iCloud (S0+):** [`docs/BLUEPRINT_CLOUD_SOURCES.md`](docs/BLUEPRINT_CLOUD_SOURCES.md) — Source Adapter model; WordPress ostáva `Site`, cloud endpointy idú cez additive `Source`.

## Implementačná roadmapa (stav)

| Fáza | Obsah | Stav v repo |
|------|--------|-------------|
| 0 | Monorepo, kontrakty, docker, migrácie, CI, secret policy, threat model | Implementované |
| 1 | Manifest, checksums, AST, scoring, redakcia, WP-CLI, batching | Implementované |
| 2 | Tenanty, RBAC, pairing, HMAC, job API, heartbeat, dashboard | Implementované |
| 3 | Worker, cache, rate limit, abuse.ch, VT-ready, Mistral | Implementované |
| 4 | Dvojkrokové schválenie, safe move, restore, audit | Implementované |
| v2 | Rust engine, Tauri, sandbox | Roadmapa |

## Licencia a prevádzka

Self-hosted na spravovanom VPS. Provider režimy: `disabled` | `community` | `commercial`.
