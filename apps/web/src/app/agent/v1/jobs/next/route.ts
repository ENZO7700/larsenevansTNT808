import { NextRequest } from "next/server";
import { authenticateAgentRequest } from "@/lib/agent-auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { jsonError, jsonOk } from "@/lib/http";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const body = "";
  const auth = await authenticateAgentRequest({
    method: "GET",
    path: "/agent/v1/jobs/next",
    headers: req.headers,
    body,
  });
  if (!auth) {
    return jsonError(401, "unauthorized");
  }

  // Heartbeat optional query params
  const agentVersion = req.nextUrl.searchParams.get("agentVersion") ?? undefined;
  const phpVersion = req.nextUrl.searchParams.get("phpVersion") ?? undefined;
  const wordpressVersion = req.nextUrl.searchParams.get("wordpressVersion") ?? undefined;
  const siteUrl = req.nextUrl.searchParams.get("siteUrl") ?? undefined;

  await prisma.site.update({
    where: { id: auth.siteId },
    data: {
      lastHeartbeatAt: new Date(),
      agentVersion,
      phpVersion,
      wordpressVersion,
      siteUrl: siteUrl || undefined,
    },
  });

  const next = await prisma.agentJob.findFirst({
    where: { siteId: auth.siteId, status: "queued" },
    orderBy: { createdAt: "asc" },
  });

  if (!next) {
    return jsonOk({
      job: null,
      serverTime: new Date().toISOString(),
      minAgentVersion: "1.0.0",
    });
  }

  await prisma.agentJob.update({
    where: { id: next.id },
    data: { status: "assigned", assignedAt: new Date() },
  });

  if (next.scanJobId && next.type === "scan") {
    await prisma.scanJob.update({
      where: { id: next.scanJobId },
      data: { status: "assigned", assignedAt: new Date() },
    });
  }

  await writeAudit({
    tenantId: auth.tenantId,
    actorType: "agent",
    actorId: auth.siteId,
    action: "agent.job_assigned",
    targetType: "agent_job",
    targetId: next.id,
  });

  return jsonOk({
    job: next.payload as Prisma.JsonObject,
    serverTime: new Date().toISOString(),
    minAgentVersion: "1.0.0",
  });
}
