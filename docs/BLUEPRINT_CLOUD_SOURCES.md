# LEAVS Blueprint: Multi-Source Scanning (WordPress + iCloud + …)

**Product principle (unchanged):** deterministic detection decides · AI explains · humans approve remediation.

**Status:** design + S0 foundation (control-plane Source stubs). macOS/iOS agents are S1+.

## Critical truth about iCloud

iCloud cannot be scanned like WordPress (outbound agent on a server with `ABSPATH`). Apple does not provide a third-party server-side “scan entire iCloud Drive” API. Realistic paths:

| Path | Reality |
|------|---------|
| **A. Desktop/mobile agent (recommended)** | Agent on Mac/iPhone reads the **local mirror** of iCloud Drive (File Provider) and sends only metadata + hash + redacted signals |
| **B. MDM / Managed Apple** | Enterprise devices via MDM + endpoint agent (not “cloud API scan”) |
| **C. CloudKit / iCloud API** | Limited to **your** app container data, not the user’s iCloud Drive |
| **D. Export / sync folder** | User syncs an iCloud folder onto a VPS/agent host → classic filesystem scan |

This blueprint assumes **no magical Apple API** — a **Source Adapter** model + **endpoint agents**.

---

## 1. Goal

One control plane, multiple **Source** kinds:

- `wordpress` — existing PHP agent (`Site` entity)
- `icloud_drive` — Mac/iOS agent + local iCloud Drive mount (`Source` entity)
- Later: `onedrive`, `google_drive`, `s3`, `local_fs`, `nas`

Each Source has pairing/auth context, scan jobs, findings (path/key, hash, evidence), and **no auto-quarantine** without human approval.

---

## 2. Architecture

```mermaid
flowchart TB
  subgraph cp [Control_Plane]
    API[Next_API]
    DB[(Postgres)]
    Q[Redis_BullMQ]
  end
  subgraph agents [Outbound_Agents]
    WP[WordPress_Agent]
    MAC[macOS_Endpoint_Agent]
    IOS[iOS_Endpoint_Agent]
  end
  subgraph sources [Local_Sources]
    WPFS[WP_Filesystem]
    ICD[iCloud_Drive_FileProvider]
  end
  API --> DB
  API --> Q
  WP -->|HMAC_HTTPS| API
  MAC -->|HMAC_HTTPS| API
  IOS -->|HMAC_HTTPS| API
  WP --> WPFS
  MAC --> ICD
  IOS --> ICD
```

**Invariants (extension of current model):**

- Agent only initiates **outbound HTTPS + HMAC** (same as WP).
- Tenant comes from auth, never from the request body.
- Full files never leave the device by default — only hash, path, size, MIME, rule IDs, redacted snippets (if any).
- Quarantine = **local move / soft-delete / isolation** on the device after approval — not “delete in Apple cloud without UI”.

**S0 implementation note:** WordPress remains the `Site` model. Non-WP endpoints use an additive `Source` + `SourceIcloudProfile` model. Findings/jobs stay on `siteId` until S1 wires cloud jobs.

---

## 3. Data model

```text
Source {
  id, tenantId
  kind: wordpress | icloud_drive | ...
  name
  operationalMode: report_only | normal | maintenance
  agentType: wordpress_php | macos_native | ios_native
  lastHeartbeatAt
  capabilities: String[]   // scan, quarantine, restore
  // pairing / HMAC secret fields (parallel to Site)
}

SourceIcloudProfile {
  sourceId
  deviceId
  platform: macos | ios | ipados
  icloudAccountHash   // never plaintext email; optional salted hash
  roots: String[]     // relative roots under iCloud Drive
  syncMode: local_only | include_evicted_placeholders
}
```

Cloud object identity: stable `objectKey` (e.g. `icloud://Drive/Documents/foo.pdf`) plus relative path inside an allowed root.

---

## 4. iCloud agent — what it scans

### 4.1 Scope (v1 iCloud)

- iCloud Drive folders the user/admin **explicitly** selects (picker + persisted roots).
- Optionally Desktop & Documents when stored in iCloud.
- **Not v1:** iMessage, Mail, Keychain, Health, full Photos library (Photos = separate source later).

### 4.2 Technique (macOS)

- Swift/Tauri agent with Files and Folders / Full Disk Access as required.
- Read via File Provider / NSFileCoordinator.
- Evicted placeholders: default `local_only`; `include_evicted` only with explicit consent + size caps.
- No symlink escape outside roots (same as WP scanner).

### 4.3 Detection layers (iCloud ≠ PHP AST)

| Layer | Signal |
|-------|--------|
| Manifest | SHA-256, size, mtime, MIME |
| Integrity | drift vs previous scan |
| YARA / ClamAV (optional) | local, read-only |
| Archive bomb limits | zip/rar depth/size |
| Document macros | Office/PDF risky features (metadata; not full parse in v1) |
| Filename / double-ext | `.pdf.exe`, hidden `.php` in Drive |
| Threat-intel | hash → abuse.ch / VT (as today) |
| Mistral | explain-only on redacted metadata |

PHP AST rules from WP do **not** apply to iCloud unless MIME is PHP/script.

---

## 5. Shared API contracts

- `SourceKind`, `EndpointAgentType`, `IcloudSyncMode` in `@leavs/contracts`.
- Future job types: `source_scan`, `source_quarantine_apply`, `source_quarantine_restore`.
- HMAC agent endpoints keep the same shape (`/agent/v1/jobs/next`, findings batch, quarantine result); payloads differ by `sourceKind`.

---

## 6. Quarantine / remediation (iCloud)

| Action | Behavior |
|--------|----------|
| Approve quarantine | Move file to `~/Library/Application Support/LEAVS/quarantine/` (**outside** Drive sync) |
| Hash recheck | TOCTOU like WP |
| Restore | Back to original objectKey if parent still exists |
| Conflict | UI Rescan — no silent overwrite |
| report_only | Findings only, no mutation |

Quarantine **inside** iCloud Drive would sync to every device — always quarantine outside the sync root.

---

## 7. Privacy / App Store / legal

- Privacy Nutrition Labels: Files and Folders, User Content.
- Explicit scope picker + list of scanned roots in Settings.
- Opt-in before any “download evicted files”.
- Retention same as today; no full documents to Mistral/VT without separate consent.
- `/privacy` and `/terms` must cover endpoint agents.

---

## 8. Roadmap

| Phase | Deliverable |
|-------|-------------|
| **S0** | `Source` abstraction in DB + UI “Sources”; WP stays `Site` / `kind=wordpress` in the UI list |
| **S1** | macOS agent MVP: pair, heartbeat, scan local iCloud Drive roots, findings batch, report_only |
| **S2** | Threat-intel + Mistral on cloud findings; quarantine outside sync |
| **S3** | iOS agent (more limited sandbox) |
| **S4** | Other cloud adapters (OneDrive/GDrive) |
| **S5** | Rust/Tauri unified endpoint engine (v2 roadmap) |

---

## 9. Do not

- Promise “we scan your iCloud from the cloud without an on-device app”.
- Auto-delete in iCloud.
- Upload full PDF/DOCX to AI.
- Mix WP quarantine path rules with iCloud paths.
- Treat `not_checked` / evicted placeholders as clean.

---

## 10. Pilot DoD (“iCloud scan works”)

1. Mac agent paired into a tenant.
2. User selects 1–N iCloud Drive folders.
3. Scan job creates findings with hash + relative path.
4. Dashboard shows Source = iCloud, not only WP Site.
5. `report_only` → approve quarantine → file outside sync + audit.
6. No secrets/snippets in notifications (T16).

---

## Recommendation

Ship **S0 + S1 (macOS iCloud Drive agent)** next. WordPress remains the primary product; iCloud is a second Source, not a fork of LEAVS.
