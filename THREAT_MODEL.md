# LEAVS Threat Model

## Scope

This threat model covers the control plane, worker, PostgreSQL, Redis, shared
contracts, and the WordPress agent. Scanning, pairing, HMAC authentication,
quarantine, and Mistral triage mitigations are tracked below.

## Assets

- Tenant and site identities.
- Site-scoped authentication secrets.
- Scan manifests, findings, evidence, and redacted snippets.
- Quarantine metadata and quarantined files.
- Provider and Mistral credentials.
- Operator sessions, role assignments, and audit records.
- Availability of managed WordPress sites and the control plane.

## Trust boundaries

- Operator browser to the public control plane.
- WordPress agent to the agent API over outbound HTTPS.
- Control plane and worker to PostgreSQL and Redis on an internal network.
- Worker to external threat-intelligence and Mistral APIs.
- WordPress agent to the local filesystem and optional local scanners.
- Build pipeline to produced application and plugin artifacts.

All data crossing a boundary is untrusted until authenticated and schema
validated. Provider responses and code snippets are untrusted content, not
instructions.

## Threats and required mitigations

| ID | Threat | Impact | Required mitigation | Status |
|----|--------|--------|---------------------|--------|
| T01 | Cross-tenant object access | Disclosure or mutation of another customer | Derive tenant from authenticated context; tenant-filter every query; integration tests | Implemented |
| T02 | Forged agent request | Fake findings or malicious jobs | Site-scoped HMAC, canonical request, nonce, timestamp window, constant-time comparison | Implemented |
| T03 | Replay of valid request | Duplicate mutation or stale event | Nonce store, idempotency keys, unique DB constraints | Implemented |
| T04 | Public remote WordPress command endpoint | Site takeover or denial of service | Outbound-only polling; no /scan, /clean, shell, or arbitrary path endpoint | Enforced |
| T05 | Path traversal or symlink escape | Read or quarantine files outside WordPress | Relative-path schema, realpath, allowed roots, no symlink following, hash recheck | Implemented |
| T06 | TOCTOU during quarantine | Wrong file moved after approval | Bind job to scan manifest and SHA-256; re-open and verify immediately before atomic move | Implemented |
| T07 | Prompt injection in source code | AI produces unsafe or misleading advice | Treat snippets as data, redact, bound size, structured output, no tools, mandatory human review | Implemented |
| T08 | Secret leakage in logs or prompts | Credential compromise | Central redaction, structured logs, no raw headers, secret scanning in CI | Implemented |
| T09 | Provider outage or malicious response | Missed enrichment or UI injection | Timeout, circuit breaker, cache, normalized schema, escape output, distinguish unchecked from clean | Implemented |
| T10 | Queue poisoning or duplicate delivery | Incorrect state transitions | Validate payloads, authorize job ownership, idempotent consumers, PostgreSQL as source of truth | Implemented |
| T11 | Compromised operator account | Unauthorized quarantine or restore | Strong authentication, RBAC (`viewer`/`readonly` cannot mutate), confirmation step-up for core/plugin/theme (checkboxes + reason — not MFA), append-only audit + CSV export for owner/admin | Implemented (verified by hardening tests) |
| T16 | Notification webhook abuse / leakage | Secret or snippet egress; spam | Signed HMAC payloads, HTTPS-only webhooks, no snippets/secrets/PII in payload, dedupe keys, fail-closed email if unconfigured | Implemented |
| T12 | Compromised dependency or build | Backdoored artifact | Lockfiles, pinned versions, CI checks, dependency review | Initial controls present |
| T13 | Resource exhaustion by scan input | Site outage | Batch limits, checkpoints, archive limits, memory/time budgets, CLI-first execution | File count and size limits; batching present |
| T14 | Stale or unsupported agent | False assurance | Heartbeat, minimum version policy, explicit scan_overdue and agent_offline states | Implemented |
| T15 | Unlicensed provider use | Legal and commercial exposure | Provider mode disabled/community/commercial; fail closed in commercial production | Implemented |

## Security invariants

- AI output cannot create a mutation job.
- A provider verdict cannot directly quarantine or delete a file.
- No component treats `not_checked` or `unavailable` as clean.
- Redis loss may delay work but cannot destroy authoritative security records.
- A WordPress site secret grants access only to its own site identity.
- A dashboard route must re-authorize server-side; routing middleware is never
  the sole authorization layer.
- No production secret is committed or exposed through a `NEXT_PUBLIC_*`
  variable.
- Full files are not sent to Mistral or community threat-intelligence APIs.
- Automatic deletion is outside the v1 product boundary.

## Abuse cases to test

- Submit a finding containing another tenant ID.
- Replay a correctly signed agent request.
- Use `../`, an absolute path, a null byte, and a symlink as a finding path.
- Change a file after scan approval but before quarantine.
- Put prompt instructions and a fake API key inside a source snippet.
- Return HTML/script content from a mocked provider.
- Exhaust provider quota and stop Redis during an active job.
- Attempt quarantine with a read-only operator and with an expired session.
  Covered: role gate + `canMutate("readonly") === false` / nonce uniqueness /
  double-confirmation contract / cross-tenant isolation / delivery dedupe in
  `apps/web/src/lib/hardening.test.ts`.

## Review gates

The threat model must be updated when a new external provider, mutation,
credential type, trust boundary, executable parser, or deployment topology is
introduced. Every pull request implementing a planned mitigation must link its
tests and change the corresponding status only after verification.
