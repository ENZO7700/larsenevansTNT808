import { NextRequest } from "next/server";
import { UpdateFindingReviewSchema } from "@leavs/contracts";
import { MUTATION_ROLES, VIEW_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonError, jsonOk, requestIdFromHeaders } from "@/lib/http";

type Params = { params: Promise<{ findingId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(VIEW_ROLES);
    const { findingId } = await params;
    const finding = await prisma.finding.findFirst({
      where: { id: findingId, tenantId: session.tenantId },
      include: { providerVerdicts: true },
    });
    if (!finding) return jsonError(404, "not_found");
    return jsonOk({ finding });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(MUTATION_ROLES);
    const { findingId } = await params;
    const body = UpdateFindingReviewSchema.parse(await req.json());

    if (body.state === "benign" && !body.reason) {
      return jsonError(400, "benign_requires_reason");
    }

    const existing = await prisma.finding.findFirst({
      where: { id: findingId, tenantId: session.tenantId },
    });
    if (!existing) return jsonError(404, "not_found");

    // confirmed_malicious only from deterministic source or analyst — allow analyst override with reason
    if (body.verdict === "confirmed_malicious" && !body.reason) {
      return jsonError(400, "confirmed_malicious_requires_reason");
    }

    const updated = await prisma.finding.update({
      where: { id: existing.id },
      data: {
        reviewState: body.state,
        reviewReason: body.reason,
        verdict: body.verdict ?? existing.verdict,
      },
    });

    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "finding.review_update",
      targetType: "finding",
      targetId: existing.id,
      requestId: requestIdFromHeaders(req.headers),
      before: { reviewState: existing.reviewState, verdict: existing.verdict },
      after: { reviewState: updated.reviewState, verdict: updated.verdict },
    });

    return jsonOk({ finding: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}
