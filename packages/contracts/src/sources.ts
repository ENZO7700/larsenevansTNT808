import { z } from "zod";
import {
  EndpointAgentTypeSchema,
  IcloudPlatformSchema,
  IcloudSyncModeSchema,
  SourceKindSchema,
  SourceOperationalModeSchema,
} from "./enums.js";
import { RelativePathSchema, Sha256Schema, UuidSchema } from "./paths.js";

/** Stable cloud object identity (not a filesystem absolute path). */
export const ObjectKeySchema = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^[a-z][a-z0-9+.-]*:\/\//i, "objectKey must be a URI-like key");

export const SourceResourceSchema = z
  .object({
    sourceId: UuidSchema,
    sourceKind: SourceKindSchema,
    objectKey: ObjectKeySchema.optional(),
    relativePath: RelativePathSchema.optional(),
    sha256: Sha256Schema.optional(),
    size: z.number().int().nonnegative().optional(),
    mime: z.string().max(256).optional(),
  })
  .strict();

export type SourceResource = z.infer<typeof SourceResourceSchema>;

export const CreateIcloudSourceSchema = z.object({
  kind: z.literal("icloud_drive"),
  name: z.string().min(1).max(200),
  deviceId: z.string().min(1).max(256),
  platform: IcloudPlatformSchema.default("macos"),
  roots: z.array(z.string().min(1).max(1024)).min(1).max(64),
  syncMode: IcloudSyncModeSchema.default("local_only"),
  operationalMode: SourceOperationalModeSchema.optional(),
  agentType: EndpointAgentTypeSchema.default("macos_native"),
});

export type CreateIcloudSource = z.infer<typeof CreateIcloudSourceSchema>;

/** Stub payloads for S1+ endpoint agents (not wired to /agent routes yet). */
export const SourceScanJobPayloadSchema = z.object({
  type: z.literal("source_scan"),
  jobId: UuidSchema,
  sourceId: UuidSchema,
  sourceKind: z.literal("icloud_drive"),
  roots: z.array(z.string().min(1).max(1024)).min(1),
  syncMode: IcloudSyncModeSchema,
  rulesVersion: z.string(),
  deadlineAt: z.string().datetime().optional(),
});

export const SourceQuarantineApplyPayloadSchema = z.object({
  type: z.literal("source_quarantine_apply"),
  jobId: UuidSchema,
  sourceId: UuidSchema,
  findingId: UuidSchema,
  objectKey: ObjectKeySchema,
  relativePath: RelativePathSchema,
  expectedSha256: Sha256Schema,
  quarantineRecordId: UuidSchema,
});

export const SourceQuarantineRestorePayloadSchema = z.object({
  type: z.literal("source_quarantine_restore"),
  jobId: UuidSchema,
  sourceId: UuidSchema,
  quarantineRecordId: UuidSchema,
  objectKey: ObjectKeySchema,
  relativePath: RelativePathSchema,
  expectedQuarantineSha256: Sha256Schema,
});

export const SourceAgentJobPayloadSchema = z.discriminatedUnion("type", [
  SourceScanJobPayloadSchema,
  SourceQuarantineApplyPayloadSchema,
  SourceQuarantineRestorePayloadSchema,
]);

export type SourceAgentJobPayload = z.infer<typeof SourceAgentJobPayloadSchema>;
