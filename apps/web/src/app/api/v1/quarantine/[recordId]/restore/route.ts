import { NextRequest } from "next/server";
import { RestoreRequestSchema } from "@leavs/contracts";
import { MUTATION_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonCreated, jsonError, requestIdFromHeaders } from "@/lib/http";

type Params = { params: Promise<{ recordId: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(MUTATION_ROLES);
    const { recordId } = await params;
    const body = RestoreRequestSchema.parse(await req.json());

    const record = await prisma.quarantineRecord.findFirst({
      where: { id: recordId, tenantId: session.tenantId },
    });
    if (!record) return jsonError(404, "not_found");
    if (record.status !== "applied") {
      return jsonError(400, "not_restorable");
    }
    if (!record.actualSha256) {
      return jsonError(400, "missing_quarantine_hash");
    }

    const agentJob = await prisma.agentJob.create({
      data: {
        tenantId: session.tenantId,
        siteId: record.siteId,
        type: "quarantine_restore",
        status: "queued",
        payload: {
          type: "quarantine_restore",
          jobId: crypto.randomUUID(),
          quarantineRecordId: record.id,
          relativePath: record.relativePath,
          expectedQuarantineSha256: record.actualSha256,
          onConflict: body.onConflict,
        },
      },
    });

    await prisma.quarantineRecord.update({
      where: { id: record.id },
      data: { status: "restore_pending", agentJobId: agentJob.id },
    });

    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "quarantine.restore_requested",
      targetType: "quarantine_record",
      targetId: record.id,
      requestId: requestIdFromHeaders(req.headers),
      metadata: { reason: body.reason, onConflict: body.onConflict },
    });

    return jsonCreated({
      quarantineRecordId: record.id,
      agentJobId: agentJob.id,
      status: "restore_pending",
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
