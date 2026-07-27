import { NextRequest } from "next/server";
import { ADMIN_ROLES, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { decryptString } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { signNotificationPayload } from "@leavs/contracts";
import { handleRouteError, jsonError, jsonOk, requestIdFromHeaders } from "@/lib/http";

type Params = { params: Promise<{ endpointId: string }> };

/** Signed test delivery to a single endpoint (does not require test_ping in events[]). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const { endpointId } = await params;
    const ep = await prisma.notificationEndpoint.findFirst({
      where: { id: endpointId, tenantId: session.tenantId },
    });
    if (!ep) return jsonError(404, "not_found");

    const env = getEnv();
    const secret = decryptString(ep.secretEnc, env.ENCRYPTION_MASTER_KEY);
    const dedupeKey = `test_ping:${ep.id}:${Date.now()}`;
    const signed = signNotificationPayload(
      {
        event: "test_ping",
        tenantId: session.tenantId,
        occurredAt: new Date().toISOString(),
        dedupeKey,
        resource: { status: "test" },
      },
      secret,
    );

    if (ep.kind === "webhook") {
      if (!ep.url?.startsWith("https://")) return jsonError(400, "webhook_requires_https");
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      try {
        const res = await fetch(ep.url, {
          method: "POST",
          headers: signed.headers,
          body: signed.body,
          signal: ctrl.signal,
          redirect: "error",
        });
        if (!res.ok) return jsonError(502, `webhook_http_${res.status}`);
      } finally {
        clearTimeout(t);
      }
    } else {
      return jsonError(400, "ping_webhook_only");
    }

    await prisma.notificationDelivery.create({
      data: {
        endpointId: ep.id,
        dedupeKey,
        eventType: "test_ping",
        status: "sent",
        attempts: 1,
      },
    });

    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "notification_endpoint.ping",
      targetType: "notification_endpoint",
      targetId: ep.id,
      requestId: requestIdFromHeaders(req.headers),
    });

    return jsonOk({ ok: true, dedupeKey });
  } catch (err) {
    return handleRouteError(err);
  }
}
