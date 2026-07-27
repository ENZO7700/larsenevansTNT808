import { z } from "zod";
import { UuidSchema } from "./paths.js";

export const NotificationEventSchema = z.enum([
  "agent_offline",
  "finding_high_risk",
  "quarantine_applied",
  "quarantine_conflict",
  "scan_failed",
  "test_ping",
]);

export type NotificationEvent = z.infer<typeof NotificationEventSchema>;

export const NotificationResourceSchema = z
  .object({
    siteId: UuidSchema.optional(),
    findingId: UuidSchema.optional(),
    quarantineRecordId: UuidSchema.optional(),
    scanJobId: UuidSchema.optional(),
    relativePath: z.string().max(4096).optional(),
    verdict: z.string().max(64).optional(),
    status: z.string().max(64).optional(),
  })
  .strict();

export const NotificationPayloadSchema = z
  .object({
    event: NotificationEventSchema,
    tenantId: UuidSchema,
    occurredAt: z.string().datetime(),
    dedupeKey: z.string().min(8).max(256),
    resource: NotificationResourceSchema,
    timestamp: z.string().regex(/^\d+$/),
    nonce: z.string().min(16).max(128),
  })
  .strict();

export type NotificationPayload = z.infer<typeof NotificationPayloadSchema>;

/** Forbidden keys that must never appear in notification payloads. */
export const NOTIFICATION_FORBIDDEN_KEYS = [
  "snippet",
  "snippetRedacted",
  "siteSecret",
  "password",
  "passwordHash",
  "secret",
  "secretEnc",
  "pairingCode",
  "token",
  "authorization",
  "email",
] as const;

export function buildNotifyCanonical(params: {
  timestamp: string;
  nonce: string;
  bodySha256: string;
  tenantId: string;
}): string {
  return ["LEAVS-NOTIFY-v1", params.timestamp, params.nonce, params.bodySha256, params.tenantId].join(
    "\n",
  );
}

export function stripForbiddenNotificationFields(
  input: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    const lower = k.toLowerCase();
    if (NOTIFICATION_FORBIDDEN_KEYS.some((f) => lower.includes(f.toLowerCase()))) {
      continue;
    }
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = stripForbiddenNotificationFields(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}
