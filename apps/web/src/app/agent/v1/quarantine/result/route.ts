import { NextRequest } from "next/server";
import { z } from "zod";
import { authenticateAgentRequest } from "@/lib/agent-auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { enqueueNotification } from "@/lib/queue";
import { jsonError, jsonOk } from "@/lib/http";

const Body = z.object({
  quarantineRecordId: z.string().uuid(),
  status: z.enum(["applied", "conflict", "failed", "restored"]),
  actualSha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  quarantineToken: z.string().optional(),
  message: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const auth = await authenticateAgentRequest({
    method: "POST",
    path: "/agent/v1/quarantine/result",
    headers: req.headers,
    body: raw,
  });
  if (!auth) return jsonError(401, "unauthorized");

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(JSON.parse(raw));
  } catch {
    return jsonError(400, "invalid_request");
  }

  const record = await prisma.quarantineRecord.findFirst({
    where: {
      id: body.quarantineRecordId,
      siteId: auth.siteId,
      tenantId: auth.tenantId,
    },
  });
  if (!record) return jsonError(404, "not_found");

  await prisma.quarantineRecord.update({
    where: { id: record.id },
    data: {
      status: body.status,
      actualSha256: body.actualSha256,
      quarantineToken: body.quarantineToken,
      conflictNote: body.status === "conflict" ? body.message : undefined,
      appliedAt: body.status === "applied" ? new Date() : undefined,
      restoredAt: body.status === "restored" ? new Date() : undefined,
    },
  });

  if (body.status === "restored") {
    const scanJob = await prisma.scanJob.create({
      data: {
        tenantId: auth.tenantId,
        siteId: auth.siteId,
        profile: "standard",
        status: "queued",
        rulesVersion: "1.0.0",
      },
    });
    await prisma.agentJob.create({
      data: {
        tenantId: auth.tenantId,
        siteId: auth.siteId,
        type: "scan",
        scanJobId: scanJob.id,
        status: "queued",
        payload: {
          type: "scan",
          jobId: scanJob.id,
          profile: "standard",
          allowedRoots: [],
          rulesVersion: "1.0.0",
          limits: {
            maxEntries: 100_000,
            maxFileBytes: 50 * 1024 * 1024,
            maxPhpBytes: 2 * 1024 * 1024,
            batchSize: 200,
          },
        },
      },
    });
  }

  await writeAudit({
    tenantId: auth.tenantId,
    actorType: "agent",
    actorId: auth.siteId,
    action: `quarantine.${body.status}`,
    targetType: "quarantine_record",
    targetId: record.id,
    metadata: { message: body.message },
  });

  if (body.status === "applied" || body.status === "conflict") {
    const event = body.status === "applied" ? "quarantine_applied" : "quarantine_conflict";
    await enqueueNotification({
      tenantId: auth.tenantId,
      event,
      dedupeKey: `${event}:${record.id}`,
      resource: {
        siteId: auth.siteId,
        quarantineRecordId: record.id,
        findingId: record.findingId,
        relativePath: record.relativePath,
        status: body.status,
      },
    });
  }

  return jsonOk({ accepted: true });
}
