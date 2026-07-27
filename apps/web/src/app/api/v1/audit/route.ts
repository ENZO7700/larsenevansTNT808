import { NextRequest } from "next/server";
import { VIEW_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, jsonOk } from "@/lib/http";

export async function GET(req: NextRequest) {
  try {
    const session = await requireRole(VIEW_ROLES);
    const sp = req.nextUrl.searchParams;
    const action = sp.get("action") || undefined;
    const actorType = sp.get("actorType") || undefined;
    const actorId = sp.get("actorId") || undefined;
    const from = sp.get("from");
    const to = sp.get("to");
    const take = Math.min(Number(sp.get("limit") || 100), 500);

    const logs = await prisma.auditLog.findMany({
      where: {
        tenantId: session.tenantId,
        ...(action ? { action: { contains: action } } : {}),
        ...(actorType ? { actorType } : {}),
        ...(actorId ? { actorId } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take,
    });

    return jsonOk({
      logs: logs.map((l) => ({
        id: l.id,
        createdAt: l.createdAt.toISOString(),
        actorType: l.actorType,
        actorId: l.actorId,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
