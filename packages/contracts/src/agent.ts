import { z } from "zod";
import {
  AgentJobTypeSchema,
  EvidenceStatusSchema,
  IntegrityIssueKindSchema,
  ScanProfileSchema,
  VerdictSchema,
} from "./enums.js";
import { RelativePathSchema, Sha256Schema, UuidSchema } from "./paths.js";

export const HmacHeadersSchema = z.object({
  "x-leavs-site-id": UuidSchema,
  "x-leavs-timestamp": z.string().regex(/^\d+$/),
  "x-leavs-nonce": z.string().min(16).max(128),
  "x-leavs-signature": z.string().min(32).max(256),
  "x-leavs-content-sha256": Sha256Schema.or(z.literal("")),
});

export type HmacHeaders = z.infer<typeof HmacHeadersSchema>;

export const AgentScanJobPayloadSchema = z.object({
  type: z.literal("scan"),
  jobId: UuidSchema,
  profile: ScanProfileSchema,
  allowedRoots: z.array(RelativePathSchema).default([]),
  rulesVersion: z.string(),
  deadlineAt: z.string().datetime().optional(),
  limits: z
    .object({
      maxEntries: z.number().int().positive().default(100_000),
      maxFileBytes: z.number().int().positive().default(50 * 1024 * 1024),
      maxPhpBytes: z.number().int().positive().default(2 * 1024 * 1024),
      batchSize: z.number().int().positive().default(200),
    })
    .default({}),
  checkpoint: z
    .object({
      cursor: z.string().optional(),
      processed: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

export const AgentQuarantineJobPayloadSchema = z.object({
  type: z.literal("quarantine_apply"),
  jobId: UuidSchema,
  findingId: UuidSchema,
  relativePath: RelativePathSchema,
  expectedSha256: Sha256Schema,
  quarantineRecordId: UuidSchema,
});

export const AgentRestoreJobPayloadSchema = z.object({
  type: z.literal("quarantine_restore"),
  jobId: UuidSchema,
  quarantineRecordId: UuidSchema,
  relativePath: RelativePathSchema,
  expectedQuarantineSha256: Sha256Schema,
});

export const AgentJobPayloadSchema = z.discriminatedUnion("type", [
  AgentScanJobPayloadSchema,
  AgentQuarantineJobPayloadSchema,
  AgentRestoreJobPayloadSchema,
]);

export type AgentJobPayload = z.infer<typeof AgentJobPayloadSchema>;

export const AgentNextJobResponseSchema = z.object({
  job: AgentJobPayloadSchema.nullable(),
  serverTime: z.string().datetime(),
  minAgentVersion: z.string().optional(),
});

export const AgentJobEventSchema = z.object({
  eventType: z.enum([
    "assigned",
    "progress",
    "checkpoint",
    "manifest_complete",
    "batch_complete",
    "completed",
    "failed",
    "conflict",
  ]),
  message: z.string().max(2000).optional(),
  progress: z
    .object({
      processed: z.number().int().nonnegative().optional(),
      totalHint: z.number().int().nonnegative().optional(),
      percent: z.number().min(0).max(100).optional(),
    })
    .optional(),
  checkpoint: z.record(z.unknown()).optional(),
  occurredAt: z.string().datetime(),
  idempotencyKey: z.string().min(8).max(128),
});

export type AgentJobEvent = z.infer<typeof AgentJobEventSchema>;

export const EvidenceItemSchema = z.object({
  kind: z.string().min(1).max(64),
  ruleId: z.string().min(1).max(128).optional(),
  ruleVersion: z.string().max(64).optional(),
  status: EvidenceStatusSchema,
  message: z.string().max(2000).optional(),
  snippet: z.string().max(240).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const FindingBatchItemSchema = z.object({
  clientFindingKey: z.string().min(1).max(256),
  relativePath: RelativePathSchema,
  sha256: Sha256Schema.optional(),
  previousSha256: Sha256Schema.optional(),
  fileSize: z.number().int().nonnegative().optional(),
  mtimeMs: z.number().int().optional(),
  category: z.string().max(64).optional(),
  suggestedVerdict: VerdictSchema.optional(),
  score: z.number().min(0).max(100).optional(),
  evidence: z.array(EvidenceItemSchema).min(1),
});

export type FindingBatchItem = z.infer<typeof FindingBatchItemSchema>;

export const FindingsBatchRequestSchema = z.object({
  jobId: UuidSchema,
  batchId: z.string().min(1).max(128),
  findings: z.array(FindingBatchItemSchema).max(500),
  isFinal: z.boolean().default(false),
});

export type FindingsBatchRequest = z.infer<typeof FindingsBatchRequestSchema>;

export const IntegrityFindingSchema = z.object({
  relativePath: RelativePathSchema,
  kind: IntegrityIssueKindSchema,
  expected: z.string().optional(),
  actual: z.string().optional(),
});

export const LocalScanReportSchema = z.object({
  reportVersion: z.literal("1.0"),
  profile: ScanProfileSchema,
  wordpressVersion: z.string().optional(),
  locale: z.string().optional(),
  rootFingerprint: z.string(),
  manifest: z.object({
    entryCount: z.number().int().nonnegative(),
    fileCount: z.number().int().nonnegative(),
    skippedCount: z.number().int().nonnegative(),
    digest: Sha256Schema,
  }),
  checksumSource: z.string().optional(),
  integrityStatus: EvidenceStatusSchema,
  integrityFindings: z.array(IntegrityFindingSchema).default([]),
  findings: z.array(FindingBatchItemSchema).default([]),
  generatedAt: z.string().datetime(),
});

export type LocalScanReport = z.infer<typeof LocalScanReportSchema>;

export const AgentHeartbeatSchema = z.object({
  agentVersion: z.string(),
  phpVersion: z.string(),
  wordpressVersion: z.string().optional(),
  siteUrl: z.string().url().optional(),
  operationalNotes: z.string().max(500).optional(),
});

export type AgentHeartbeat = z.infer<typeof AgentHeartbeatSchema>;

export { AgentJobTypeSchema };
