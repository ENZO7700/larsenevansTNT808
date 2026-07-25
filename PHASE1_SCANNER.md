# Phase 1 Local Scanner

## Implemented behavior

The scanner is a read-only PHP service under
`agents/wordpress/src/Scanner`. It has no HTTP route and does not execute
inspected source code.

## File manifest

- Canonicalizes one existing scan root.
- Rejects null bytes, traversal, absolute Unix paths, and Windows drive paths.
- Traverses directories iteratively without following symlinks.
- Enforces a default limit of 100,000 visited filesystem entries.
- Hashes regular files up to 50 MiB with SHA-256.
- Records skipped symlinks, special files, unreadable entries, and oversized
  files instead of reporting them as clean.
- Revalidates canonical containment after hashing and marks a path unsafe if
  its type or target changed during traversal.
- Sorts entries before producing a deterministic manifest digest.
- Exposes a root fingerprint rather than the absolute server path.

## Checksum integrity

`WordPressCoreChecksumProvider` loads checksums through WordPress'
`get_core_checksums()` function. `ChecksumVerifier` independently validates
provider paths and accepts MD5 or SHA-256 values. MD5 support exists because the
official WordPress core checksum service uses it; the file manifest still uses
SHA-256.

Only integrity problems are emitted: missing, mismatch, unreadable,
unsafe_file_type, invalid_checksum, and invalid_checksum_path. Missing
network checksums produce `integrityStatus: unavailable`, never clean.

## AST rules

PHP files up to 2 MiB are parsed with nikic/php-parser without inclusion or
execution. Phase 1 provides:

| Rule ID | Signal |
|---------|--------|
| php.direct-eval | Direct runtime eval |
| php.obfuscated-eval-chain | eval receives data from a common decoder |
| php.dynamic-call-superglobal | Dynamic call consumes request superglobal data |
| php.critical-sink-superglobal | Request data reaches an OS command sink |
| php.parse-error | Malformed PHP could not be parsed |
| php.file-changed | Content no longer matches the manifest SHA-256 |
| php.unsafe-path | Path containment or file type changed after traversal |

These are evidence signals, not malware verdicts. A rule cannot quarantine,
delete, modify, or upload a file.

Snippets are limited to one line and 240 characters. Authorization bearer
values, common secret assignments, and WordPress key/salt values are redacted
before the report is created.

## WP-CLI interface

```
wp leavs scan start --profile=standard
wp leavs scan status --job=<uuid> --format=json
wp leavs pair --code=<one-time-code>
wp leavs doctor
wp leavs quarantine apply --job=<uuid>
wp leavs quarantine restore --record=<uuid>
```

Phase 1 intentionally accepts the standard profile and always scans
ABSPATH. It fetches WordPress core checksums when available and returns a
stable JSON report containing:

- report version and profile,
- WordPress version and locale,
- root fingerprint,
- manifest counts and digest,
- checksum source and integrity findings,
- AST findings with rule provenance and redacted snippets.

## Fixtures and tests

Fixtures are inert source files that are parsed but never included. They cover a
clean plugin, direct/decoded eval, dynamic calls, and a critical sink.
Additional runtime fixtures cover malformed PHP, oversized files, traversal,
absolute paths, symlinks, checksum mismatch, missing files, and a content
change after manifest creation.

```bash
pnpm agent:lint
pnpm agent:test
pnpm agent:audit
```

## Explicitly deferred / extended in later phases

- Token-based fallback rules for malformed PHP (partially in scoring pipeline).
- Shannon entropy and long-token heuristics (basic entropy in scoring).
- Risk scoring and evidence correlation (control plane + agent scoring).
- WordPress.org plugin checksum inventory (scaffold + core done).
- Incremental persistence, batching, and checkpoints (agent job runner).
- Remote job transport, HMAC authentication, providers, Mistral, and quarantine
  (Phases 2–4).
