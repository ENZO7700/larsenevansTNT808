import { NextRequest } from "next/server";
import { ADMIN_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError } from "@/lib/http";
import { redactSecrets } from "@leavs/contracts";

function csvEscape(value: string): string {
  const redacted = redactSecrets(value);
  if (/[",\n\r]/.test(redacted)) {
    return `"${redacted.replace(/"/g, '""')}"`;
  }
  return redacted;
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const sp = req.nextUrl.searchParams;
    const action = sp.get("action") || undefined;
    const actorType = sp.get("actorType") || undefined;
    const actorId = sp.get("actorId") || undefined;
    const from = sp.get("from");
    const to = sp.get("to");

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
      take: 5000,
    });

    const header = ["createdAt", "actorType", "actorId", "action", "targetType", "targetId"];
    const lines = [
      header.join(","),
      ...logs.map((l) =>
        [
          csvEscape(l.createdAt.toISOString()),
          csvEscape(l.actorType),
          csvEscape(l.actorId ?? ""),
          csvEscape(l.action),
          csvEscape(l.targetType),
          csvEscape(l.targetId ?? ""),
        ].join(","),
      ),
    ];

    return new Response(lines.join("\n") + "\n", {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="leavs-audit-${session.tenantId.slice(0, 8)}.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
