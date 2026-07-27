import { z } from "zod";

export const RoleSchema = z.enum([
  "owner",
  "admin",
  "analyst",
  "viewer",
  "readonly",
]);
export type Role = z.infer<typeof RoleSchema>;

export const ScanProfileSchema = z.enum(["quick", "standard", "deep"]);
export type ScanProfile = z.infer<typeof ScanProfileSchema>;

export const ScanJobStatusSchema = z.enum([
  "queued",
  "assigned",
  "running",
  "enriching",
  "triaging",
  "completed",
  "failed",
  "cancelled",
  "partial",
]);
export type ScanJobStatus = z.infer<typeof ScanJobStatusSchema>;

export const EvidenceStatusSchema = z.enum([
  "planned",
  "verified",
  "failed",
  "unavailable",
  "not_checked",
]);
export type EvidenceStatus = z.infer<typeof EvidenceStatusSchema>;

export const VerdictSchema = z.enum([
  "informational",
  "suspicious",
  "high_risk",
  "confirmed_malicious",
]);
export type Verdict = z.infer<typeof VerdictSchema>;

export const FindingReviewStateSchema = z.enum([
  "new",
  "investigating",
  "benign",
  "accepted_risk",
  "remediation_pending",
  "resolved",
]);
export type FindingReviewState = z.infer<typeof FindingReviewStateSchema>;

export const ProviderLicenseModeSchema = z.enum([
  "disabled",
  "community",
  "commercial",
]);
export type ProviderLicenseMode = z.infer<typeof ProviderLicenseModeSchema>;

export const ProviderVerdictLabelSchema = z.enum([
  "unknown",
  "clean",
  "suspicious",
  "malicious",
  "unavailable",
  "not_checked",
]);
export type ProviderVerdictLabel = z.infer<typeof ProviderVerdictLabelSchema>;

export const AgentJobTypeSchema = z.enum([
  "scan",
  "quarantine_apply",
  "quarantine_restore",
  // Multi-source endpoint agents (S1+) — payloads in sources.ts
  "source_scan",
  "source_quarantine_apply",
  "source_quarantine_restore",
]);
export type AgentJobType = z.infer<typeof AgentJobTypeSchema>;

export const SiteOperationalModeSchema = z.enum([
  "report_only",
  "normal",
  "maintenance",
]);
export type SiteOperationalMode = z.infer<typeof SiteOperationalModeSchema>;

/** Non-WP sources use the same operational modes as sites. */
export const SourceOperationalModeSchema = SiteOperationalModeSchema;
export type SourceOperationalMode = SiteOperationalMode;

/**
 * Source kinds. `wordpress` remains the Site entity in S0;
 * `icloud_drive` uses the additive Source model.
 * Reserved for later: onedrive, google_drive, s3, local_fs, nas.
 */
export const SourceKindSchema = z.enum(["wordpress", "icloud_drive"]);
export type SourceKind = z.infer<typeof SourceKindSchema>;

export const EndpointAgentTypeSchema = z.enum([
  "wordpress_php",
  "macos_native",
  "ios_native",
]);
export type EndpointAgentType = z.infer<typeof EndpointAgentTypeSchema>;

export const IcloudSyncModeSchema = z.enum([
  "local_only",
  "include_evicted_placeholders",
]);
export type IcloudSyncMode = z.infer<typeof IcloudSyncModeSchema>;

export const IcloudPlatformSchema = z.enum(["macos", "ios", "ipados"]);
export type IcloudPlatform = z.infer<typeof IcloudPlatformSchema>;

export const IntegrityIssueKindSchema = z.enum([
  "missing",
  "mismatch",
  "unreadable",
  "unsafe_file_type",
  "invalid_checksum",
  "invalid_checksum_path",
]);
export type IntegrityIssueKind = z.infer<typeof IntegrityIssueKindSchema>;
