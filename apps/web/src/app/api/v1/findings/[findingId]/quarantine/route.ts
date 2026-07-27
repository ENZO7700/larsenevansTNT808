import { NextRequest } from "next/server";
import { QuarantineRequestSchema } from "@leavs/contracts";
import { MUTATION_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonCreated, jsonError, requestIdFromHeaders } from "@/lib/http";

type Params = { params: Promise<{ findingId: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(MUTATION_ROLES);
    const { findingId } = await params;
    const body = QuarantineRequestSchema.parse(await req.json());

    const finding = await prisma.finding.findFirst({
      where: { id: findingId, tenantId: session.tenantId },
      include: { site: true },
    });
    if (!finding) return jsonError(404, "not_found");
    if (!finding.sha256) return jsonError(400, "missing_hash");
    if (finding.site.operationalMode === "report_only") {
      return jsonError(400, "report_only_mode");
    }

    const isCoreOrPlugin =
      finding.relativePath.startsWith("wp-admin/") ||
      finding.relativePath.startsWith("wp-includes/") ||
      finding.relativePath.startsWith("wp-content/plugins/") ||
      finding.relativePath.startsWith("wp-content/themes/");

    if (isCoreOrPlugin && (!body.confirmCoreOrPlugin || !body.maintenanceWindowAck)) {
      return jsonError(400, "double_confirmation_required");
    }

    const record = await prisma.quarantineRecord.create({
      data: {
        tenantId: session.tenantId,
        siteId: finding.siteId,
        findingId: finding.id,
        relativePath: finding.relativePath,
        expectedSha256: finding.sha256,
        status: "approved",
        reason: body.reason,
        approvedById: session.userId,
        approvedAt: new Date(),
      },
    });

    const agentJob = await prisma.agentJob.create({
      data: {
        tenantId: session.tenantId,
        siteId: finding.siteId,
        type: "quarantine_apply",
        status: "queued",
        payload: {
          type: "quarantine_apply",
          jobId: crypto.randomUUID(),
          findingId: finding.id,
          relativePath: finding.relativePath,
          expectedSha256: finding.sha256,
          quarantineRecordId: record.id,
        },
      },
    });

    await prisma.quarantineRecord.update({
      where: { id: record.id },
      data: { agentJobId: agentJob.id },
    });

    await prisma.finding.update({
      where: { id: finding.id },
      data: { reviewState: "remediation_pending" },
    });

    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "quarantine.approve",
      targetType: "quarantine_record",
      targetId: record.id,
      requestId: requestIdFromHeaders(req.headers),
      before: {
        findingId: finding.id,
        verdict: finding.verdict,
        reviewState: finding.reviewState,
        sha256: finding.sha256,
        relativePath: finding.relativePath,
      },
      after: {
        quarantineRecordId: record.id,
        agentJobId: agentJob.id,
        status: "approved",
        confirmCoreOrPlugin: Boolean(body.confirmCoreOrPlugin),
        maintenanceWindowAck: Boolean(body.maintenanceWindowAck),
        reasonLength: body.reason.length,
        expectedSha256: finding.sha256,
      },
    });

    return jsonCreated({
      quarantineRecordId: record.id,
      agentJobId: agentJob.id,
      status: "approved",
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
