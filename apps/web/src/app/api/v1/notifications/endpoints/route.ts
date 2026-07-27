import { NextRequest } from "next/server";
import { z } from "zod";
import { NotificationEventSchema } from "@leavs/contracts";
import { ADMIN_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { encryptString, randomToken } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonCreated, jsonError, jsonOk, requestIdFromHeaders } from "@/lib/http";

const CreateBody = z.object({
  kind: z.enum(["webhook", "email"]),
  url: z.string().url().optional(),
  emailTo: z.string().email().optional(),
  events: z.array(NotificationEventSchema).min(1),
});

export async function GET() {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const endpoints = await prisma.notificationEndpoint.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: "desc" },
    });
    return jsonOk({
      endpoints: endpoints.map((e) => ({
        id: e.id,
        kind: e.kind,
        url: e.url,
        emailTo: e.emailTo,
        events: e.events,
        enabled: e.enabled,
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const body = CreateBody.parse(await req.json());
    if (body.kind === "webhook") {
      if (!body.url || !body.url.startsWith("https://")) {
        return jsonError(400, "webhook_requires_https");
      }
    }
    if (body.kind === "email" && !body.emailTo) {
      return jsonError(400, "email_requires_to");
    }

    const plaintextSecret = randomToken(32);
    const env = getEnv();
    const endpoint = await prisma.notificationEndpoint.create({
      data: {
        tenantId: session.tenantId,
        kind: body.kind,
        url: body.kind === "webhook" ? body.url : null,
        emailTo: body.kind === "email" ? body.emailTo : null,
        secretEnc: encryptString(plaintextSecret, env.ENCRYPTION_MASTER_KEY),
        events: body.events.filter((e) => e !== "test_ping"),
        enabled: true,
      },
    });

    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "notification_endpoint.create",
      targetType: "notification_endpoint",
      targetId: endpoint.id,
      requestId: requestIdFromHeaders(req.headers),
      after: { kind: body.kind, events: endpoint.events },
    });

    return jsonCreated({
      id: endpoint.id,
      kind: endpoint.kind,
      events: endpoint.events,
      /** Shown once — store securely; never logged */
      secret: plaintextSecret,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
