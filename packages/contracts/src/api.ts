import { z } from "zod";
import {
  FindingReviewStateSchema,
  ProviderLicenseModeSchema,
  ProviderVerdictLabelSchema,
  RoleSchema,
  ScanProfileSchema,
  SiteOperationalModeSchema,
  VerdictSchema,
} from "./enums.js";
import { RelativePathSchema, Sha256Schema, UuidSchema } from "./paths.js";
import { EvidenceItemSchema } from "./agent.js";

export const CreateScanJobRequestSchema = z.object({
  profile: ScanProfileSchema.default("standard"),
  scheduledFor: z.string().datetime().optional(),
});

export type CreateScanJobRequest = z.infer<typeof CreateScanJobRequestSchema>;

export const PairingCreateResponseSchema = z.object({
  code: z.string(),
  expiresAt: z.string().datetime(),
  siteId: UuidSchema,
});

export const QuarantineRequestSchema = z.object({
  reason: z.string().min(3).max(2000),
  confirmCoreOrPlugin: z.boolean().optional(),
  maintenanceWindowAck: z.boolean().optional(),
});

export type QuarantineRequest = z.infer<typeof QuarantineRequestSchema>;

export const RestoreRequestSchema = z.object({
  reason: z.string().min(3).max(2000),
  onConflict: z.enum(["abort", "export"]).default("abort"),
});

export type RestoreRequest = z.infer<typeof RestoreRequestSchema>;

export const UpdateFindingReviewSchema = z.object({
  state: FindingReviewStateSchema,
  reason: z.string().min(3).max(2000).optional(),
  verdict: VerdictSchema.optional(),
});

export type UpdateFindingReview = z.infer<typeof UpdateFindingReviewSchema>;

export const ProviderVerdictSchema = z.object({
  provider: z.string(),
  observable: z.string(),
  hash: Sha256Schema.optional(),
  verdict: ProviderVerdictLabelSchema,
  confidence: z.number().min(0).max(1).optional(),
  labels: z.array(z.string()).default([]),
  observedAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime().optional(),
  licenseMode: ProviderLicenseModeSchema,
  sourceReference: z.string().optional(),
  rawDigest: z.string().optional(),
  status: z.enum(["verified", "failed", "unavailable", "not_checked"]),
});

export type ProviderVerdict = z.infer<typeof ProviderVerdictSchema>;

export const MistralTriageSchema = z.object({
  summary: z.string().max(2000),
  category: z.string().max(128),
  confidence: z.number().min(0).max(1),
  evidence_refs: z.array(z.string()).default([]),
  recommended_actions: z.array(z.string()).default([]),
  uncertainties: z.array(z.string()).default([]),
  needs_human_review: z.literal(true),
});

export type MistralTriage = z.infer<typeof MistralTriageSchema>;

export const AuditEventSchema = z.object({
  actorType: z.enum(["user", "agent", "system", "worker"]),
  actorId: z.string().optional(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().optional(),
  requestId: z.string().optional(),
  before: z.record(z.unknown()).optional(),
  after: z.record(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const SiteSummarySchema = z.object({
  id: UuidSchema,
  name: z.string(),
  siteUrl: z.string().optional(),
  agentVersion: z.string().optional(),
  lastHeartbeatAt: z.string().datetime().nullable().optional(),
  lastScanAt: z.string().datetime().nullable().optional(),
  openFindings: z.number().int().nonnegative(),
  operationalMode: SiteOperationalModeSchema,
  agentStatus: z.enum(["online", "offline", "never_seen", "scan_overdue"]),
});

export type SiteSummary = z.infer<typeof SiteSummarySchema>;

export const FindingDetailSchema = z.object({
  id: UuidSchema,
  siteId: UuidSchema,
  jobId: UuidSchema,
  relativePath: RelativePathSchema,
  sha256: Sha256Schema.optional(),
  verdict: VerdictSchema,
  reviewState: FindingReviewStateSchema,
  score: z.number().min(0).max(100).optional(),
  evidence: z.array(EvidenceItemSchema),
  providerVerdicts: z.array(ProviderVerdictSchema).default([]),
  aiTriage: MistralTriageSchema.nullable().optional(),
});

export type FindingDetail = z.infer<typeof FindingDetailSchema>;

export const InviteUserSchema = z.object({
  email: z.string().email(),
  role: RoleSchema,
});

export { RoleSchema };
