import { VIEW_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireRole(VIEW_ROLES);
    const findings = await prisma.finding.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        site: { select: { name: true } },
      },
    });
    return jsonOk({
      findings: findings.map((f) => ({
        id: f.id,
        siteId: f.siteId,
        siteName: f.site.name,
        relativePath: f.relativePath,
        verdict: f.verdict,
        reviewState: f.reviewState,
        score: f.score,
        createdAt: f.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
