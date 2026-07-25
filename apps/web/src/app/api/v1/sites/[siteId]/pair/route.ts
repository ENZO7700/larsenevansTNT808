import { NextRequest } from "next/server";
import { ADMIN_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { generatePairingCode, hashSecret } from "@/lib/crypto";
import { handleRouteError, jsonError, jsonOk, requestIdFromHeaders } from "@/lib/http";

type Params = { params: Promise<{ siteId: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const { siteId } = await params;
    const site = await prisma.site.findFirst({
      where: { id: siteId, tenantId: session.tenantId },
    });
    if (!site) return jsonError(404, "not_found");

    const code = generatePairingCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await prisma.site.update({
      where: { id: site.id },
      data: {
        pairingCodeHash: hashSecret(code),
        pairingExpiresAt: expiresAt,
      },
    });
    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "site.pairing_code_issued",
      targetType: "site",
      targetId: site.id,
      requestId: requestIdFromHeaders(req.headers),
      metadata: { expiresAt: expiresAt.toISOString() },
    });
    return jsonOk({
      code,
      expiresAt: expiresAt.toISOString(),
      siteId: site.id,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
