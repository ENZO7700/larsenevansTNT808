import { NextRequest } from "next/server";
import { CreateScanJobRequestSchema } from "@leavs/contracts";
import { MUTATION_ROLES, requireRole, VIEW_ROLES } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonCreated, jsonError, jsonOk, requestIdFromHeaders } from "@/lib/http";

type Params = { params: Promise<{ siteId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(VIEW_ROLES);
    const { siteId } = await params;
    const site = await prisma.site.findFirst({
      where: { id: siteId, tenantId: session.tenantId },
    });
    if (!site) return jsonError(404, "not_found");
    const jobs = await prisma.scanJob.findMany({
      where: { siteId, tenantId: session.tenantId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return jsonOk({ jobs });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(MUTATION_ROLES);
    const { siteId } = await params;
    const site = await prisma.site.findFirst({
      where: { id: siteId, tenantId: session.tenantId },
    });
    if (!site) return jsonError(404, "not_found");
    if (!site.siteSecretEnc) {
      return jsonError(400, "site_not_paired");
    }

    const body = CreateScanJobRequestSchema.parse(await req.json().catch(() => ({})));
    const scanJob = await prisma.scanJob.create({
      data: {
        tenantId: session.tenantId,
        siteId: site.id,
        profile: body.profile,
        status: "queued",
        createdById: session.userId,
        rulesVersion: "1.0.0",
      },
    });

    await prisma.agentJob.create({
      data: {
        tenantId: session.tenantId,
        siteId: site.id,
        type: "scan",
        scanJobId: scanJob.id,
        status: "queued",
        payload: {
          type: "scan",
          jobId: scanJob.id,
          profile: body.profile,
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

    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "scan_job.create",
      targetType: "scan_job",
      targetId: scanJob.id,
      requestId: requestIdFromHeaders(req.headers),
      after: { profile: body.profile, siteId: site.id },
    });

    return jsonCreated({
      id: scanJob.id,
      status: scanJob.status,
      profile: scanJob.profile,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
