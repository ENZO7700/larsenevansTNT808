import { NextRequest } from "next/server";
import { z } from "zod";
import { ADMIN_ROLES, requireRole, VIEW_ROLES } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonCreated, jsonOk, requestIdFromHeaders } from "@/lib/http";
import { agentStatus } from "@/lib/utils";

const CreateSite = z.object({
  name: z.string().min(1).max(200),
  siteUrl: z.string().url().optional(),
  operationalMode: z.enum(["report_only", "normal", "maintenance"]).optional(),
});

export async function GET() {
  try {
    const session = await requireRole(VIEW_ROLES);
    const sites = await prisma.site.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { name: "asc" },
    });
    const openBySite = await prisma.finding.groupBy({
      by: ["siteId"],
      where: {
        tenantId: session.tenantId,
        reviewState: { in: ["new", "investigating", "remediation_pending"] },
      },
      _count: true,
    });
    const openMap = new Map(openBySite.map((r) => [r.siteId, r._count]));
    return jsonOk({
      sites: sites.map((s) => ({
        id: s.id,
        name: s.name,
        siteUrl: s.siteUrl,
        agentVersion: s.agentVersion,
        lastHeartbeatAt: s.lastHeartbeatAt?.toISOString() ?? null,
        lastScanAt: s.lastScanAt?.toISOString() ?? null,
        openFindings: openMap.get(s.id) ?? 0,
        operationalMode: s.operationalMode,
        agentStatus: agentStatus(s.lastHeartbeatAt, s.lastScanAt),
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const body = CreateSite.parse(await req.json());
    const site = await prisma.site.create({
      data: {
        tenantId: session.tenantId,
        name: body.name,
        siteUrl: body.siteUrl,
        operationalMode: body.operationalMode ?? "report_only",
      },
    });
    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "site.create",
      targetType: "site",
      targetId: site.id,
      requestId: requestIdFromHeaders(req.headers),
      after: { name: site.name },
    });
    return jsonCreated({ id: site.id, name: site.name });
  } catch (err) {
    return handleRouteError(err);
  }
}
