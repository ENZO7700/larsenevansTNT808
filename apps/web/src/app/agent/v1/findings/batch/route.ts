import { NextRequest } from "next/server";
import { FindingsBatchRequestSchema, type Verdict } from "@leavs/contracts";
import { authenticateAgentRequest } from "@/lib/agent-auth";
import { prisma } from "@/lib/db";
import { enqueueFindingEnrichment } from "@/lib/queue";
import { writeAudit } from "@/lib/audit";
import { jsonError, jsonOk } from "@/lib/http";
import type { Prisma } from "@prisma/client";

function mapVerdict(v?: Verdict): Verdict {
  return v ?? "suspicious";
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const auth = await authenticateAgentRequest({
    method: "POST",
    path: "/agent/v1/findings/batch",
    headers: req.headers,
    body: raw,
  });
  if (!auth) return jsonError(401, "unauthorized");

  let batch;
  try {
    batch = FindingsBatchRequestSchema.parse(JSON.parse(raw));
  } catch {
    return jsonError(400, "invalid_batch");
  }

  const scanJob = await prisma.scanJob.findFirst({
    where: {
      id: batch.jobId,
      siteId: auth.siteId,
      tenantId: auth.tenantId,
    },
  });
  if (!scanJob) return jsonError(404, "not_found");

  // Tenant isolation: never trust tenantId from body — use auth
  let created = 0;
  for (const item of batch.findings) {
    try {
      const finding = await prisma.finding.create({
        data: {
          tenantId: auth.tenantId,
          siteId: auth.siteId,
          scanJobId: scanJob.id,
          clientFindingKey: item.clientFindingKey,
          relativePath: item.relativePath,
          sha256: item.sha256,
          previousSha256: item.previousSha256,
          fileSize: item.fileSize,
          mtimeMs: item.mtimeMs != null ? BigInt(item.mtimeMs) : undefined,
          category: item.category,
          verdict: mapVerdict(item.suggestedVerdict),
          score: item.score,
          evidence: item.evidence as unknown as Prisma.InputJsonValue,
          snippetRedacted: item.evidence.find((e) => e.snippet)?.snippet,
        },
      });
      created += 1;
      await enqueueFindingEnrichment({
        tenantId: auth.tenantId,
        findingId: finding.id,
        scanJobId: scanJob.id,
      });
    } catch {
      // unique (scanJobId, clientFindingKey) — idempotent skip
    }
  }

  await prisma.scanJob.update({
    where: { id: scanJob.id },
    data: {
      findingCount: { increment: created },
      status: batch.isFinal ? "enriching" : scanJob.status === "queued" ? "running" : scanJob.status,
    },
  });

  if (batch.isFinal) {
    await writeAudit({
      tenantId: auth.tenantId,
      actorType: "agent",
      actorId: auth.siteId,
      action: "findings.batch_final",
      targetType: "scan_job",
      targetId: scanJob.id,
      metadata: { created, batchId: batch.batchId },
    });
  }

  return jsonOk({ accepted: true, created });
}
