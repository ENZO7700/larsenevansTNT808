import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { redactSecrets } from "@leavs/contracts";

function sanitizeJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  const raw = JSON.stringify(value);
  const redacted = redactSecrets(raw);
  try {
    return JSON.parse(redacted) as Prisma.InputJsonValue;
  } catch {
    return { _redacted: true } as Prisma.InputJsonValue;
  }
}

export async function writeAudit(params: {
  tenantId: string;
  actorType: "user" | "agent" | "system" | "worker";
  actorId?: string;
  action: string;
  targetType: string;
  targetId?: string;
  requestId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      tenantId: params.tenantId,
      actorType: params.actorType,
      actorId: params.actorId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      requestId: params.requestId,
      before: sanitizeJson(params.before),
      after: sanitizeJson(params.after),
      metadata: sanitizeJson(params.metadata),
    },
  });
}
