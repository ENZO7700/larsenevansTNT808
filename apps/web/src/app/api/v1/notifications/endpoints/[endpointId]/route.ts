import { NextRequest } from "next/server";
import { ADMIN_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonError, jsonOk, requestIdFromHeaders } from "@/lib/http";

type Params = { params: Promise<{ endpointId: string }> };

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const { endpointId } = await params;
    const existing = await prisma.notificationEndpoint.findFirst({
      where: { id: endpointId, tenantId: session.tenantId },
    });
    if (!existing) return jsonError(404, "not_found");
    await prisma.notificationEndpoint.delete({ where: { id: existing.id } });
    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "notification_endpoint.delete",
      targetType: "notification_endpoint",
      targetId: existing.id,
      requestId: requestIdFromHeaders(req.headers),
    });
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
