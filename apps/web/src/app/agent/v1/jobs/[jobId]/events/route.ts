import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { AgentJobEventSchema } from "@leavs/contracts";
import { authenticateAgentRequest } from "@/lib/agent-auth";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

type Params = { params: Promise<{ jobId: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const raw = await req.text();
  const auth = await authenticateAgentRequest({
    method: "POST",
    path: `/agent/v1/jobs/${(await params).jobId}/events`,
    headers: req.headers,
    body: raw,
  });
  if (!auth) return jsonError(401, "unauthorized");

  const { jobId } = await params;
  let event;
  try {
    event = AgentJobEventSchema.parse(JSON.parse(raw));
  } catch {
    return jsonError(400, "invalid_event");
  }

  const scanJob = await prisma.scanJob.findFirst({
    where: { id: jobId, siteId: auth.siteId, tenantId: auth.tenantId },
  });
  if (!scanJob) return jsonError(404, "not_found");

  const progressJson = event.progress
    ? (event.progress as Prisma.InputJsonValue)
    : undefined;
  const checkpointJson = event.checkpoint
    ? (event.checkpoint as Prisma.InputJsonValue)
    : undefined;

  try {
    await prisma.jobEvent.create({
      data: {
        scanJobId: scanJob.id,
        eventType: event.eventType,
        message: event.message,
        progress: progressJson,
        checkpoint: checkpointJson,
        idempotencyKey: event.idempotencyKey,
        occurredAt: new Date(event.occurredAt),
      },
    });
  } catch {
    // duplicate idempotency — ok
    return jsonOk({ accepted: true, duplicate: true });
  }

  const statusMap: Record<string, "running" | "completed" | "failed" | "partial"> = {
    progress: "running",
    checkpoint: "running",
    manifest_complete: "running",
    batch_complete: "running",
    completed: "completed",
    failed: "failed",
  };
  const nextStatus = statusMap[event.eventType];
  if (nextStatus) {
    await prisma.scanJob.update({
      where: { id: scanJob.id },
      data: {
        status: nextStatus,
        checkpoint: checkpointJson,
        startedAt: scanJob.startedAt ?? new Date(),
        finishedAt: nextStatus === "completed" || nextStatus === "failed" ? new Date() : undefined,
        errorMessage: event.eventType === "failed" ? event.message : undefined,
      },
    });
    if (nextStatus === "completed") {
      await prisma.site.update({
        where: { id: auth.siteId },
        data: { lastScanAt: new Date() },
      });
      await prisma.agentJob.updateMany({
        where: { scanJobId: scanJob.id, siteId: auth.siteId },
        data: { status: "completed", completedAt: new Date() },
      });
    }
    if (nextStatus === "failed") {
      const { enqueueNotification } = await import("@/lib/queue");
      await enqueueNotification({
        tenantId: auth.tenantId,
        event: "scan_failed",
        dedupeKey: `scan_failed:${scanJob.id}`,
        resource: {
          siteId: auth.siteId,
          scanJobId: scanJob.id,
          status: "failed",
        },
      });
    }
  }

  return jsonOk({ accepted: true });
}
