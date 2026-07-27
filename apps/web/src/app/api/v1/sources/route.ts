import { NextRequest } from "next/server";
import { CreateIcloudSourceSchema } from "@leavs/contracts";
import { ADMIN_ROLES, requireRole, VIEW_ROLES } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonCreated, jsonOk, requestIdFromHeaders } from "@/lib/http";

export async function GET() {
  try {
    const session = await requireRole(VIEW_ROLES);
    const sources = await prisma.source.findMany({
      where: { tenantId: session.tenantId },
      include: { icloudProfile: true },
      orderBy: { name: "asc" },
    });
    return jsonOk({
      sources: sources.map((s) => ({
        id: s.id,
        kind: s.kind,
        name: s.name,
        operationalMode: s.operationalMode,
        agentType: s.agentType,
        capabilities: s.capabilities,
        lastHeartbeatAt: s.lastHeartbeatAt?.toISOString() ?? null,
        paired: Boolean(s.sourceSecretEnc),
        icloudProfile: s.icloudProfile
          ? {
              deviceId: s.icloudProfile.deviceId,
              platform: s.icloudProfile.platform,
              roots: s.icloudProfile.roots,
              syncMode: s.icloudProfile.syncMode,
            }
          : null,
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const body = CreateIcloudSourceSchema.parse(await req.json());

    const source = await prisma.source.create({
      data: {
        tenantId: session.tenantId,
        kind: "icloud_drive",
        name: body.name,
        operationalMode: body.operationalMode ?? "report_only",
        agentType: body.agentType,
        capabilities: ["list", "hash", "quarantine_local"],
        icloudProfile: {
          create: {
            deviceId: body.deviceId,
            platform: body.platform,
            roots: body.roots,
            syncMode: body.syncMode,
          },
        },
      },
      include: { icloudProfile: true },
    });

    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "source.create",
      targetType: "source",
      targetId: source.id,
      requestId: requestIdFromHeaders(req.headers),
      after: {
        name: source.name,
        kind: source.kind,
        deviceId: source.icloudProfile?.deviceId,
      },
    });

    return jsonCreated({
      id: source.id,
      name: source.name,
      kind: source.kind,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
