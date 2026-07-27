import {
  signNotificationPayload,
  type NotificationEvent,
} from "@leavs/contracts";
import { prisma } from "@/lib/db";
import { decryptString } from "@/lib/crypto";
import { getEnv } from "@/lib/env";

export type NotifyJobPayload = {
  tenantId: string;
  event: NotificationEvent;
  dedupeKey: string;
  resource: Record<string, string | undefined>;
};

async function deliverWebhook(url: string, body: string, headers: Record<string, string>) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body,
      signal: ctrl.signal,
      redirect: "error",
    });
    if (!res.ok) throw new Error(`webhook_http_${res.status}`);
  } finally {
    clearTimeout(timer);
  }
}

async function deliverEmail(to: string, subject: string, text: string) {
  const resend = process.env.RESEND_API_KEY || "";
  if (resend) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${resend}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "leavs@notifications.local",
        to: [to],
        subject,
        text,
      }),
    });
    if (!res.ok) throw new Error(`resend_http_${res.status}`);
    return;
  }
  throw new Error("email_unconfigured");
}

/** Deliver notifications in-process (Vercel fallback when Redis/worker unavailable). */
export async function deliverNotificationsInline(job: NotifyJobPayload): Promise<void> {
  const env = getEnv();
  const endpoints = await prisma.notificationEndpoint.findMany({
    where: {
      tenantId: job.tenantId,
      enabled: true,
      events: { has: job.event },
    },
  });

  for (const ep of endpoints) {
    let delivery;
    try {
      delivery = await prisma.notificationDelivery.create({
        data: {
          endpointId: ep.id,
          dedupeKey: job.dedupeKey,
          eventType: job.event,
          status: "queued",
        },
      });
    } catch {
      continue; // dedupe
    }

    try {
      const secret = decryptString(ep.secretEnc, env.ENCRYPTION_MASTER_KEY);
      const signed = signNotificationPayload(
        {
          event: job.event,
          tenantId: job.tenantId,
          occurredAt: new Date().toISOString(),
          dedupeKey: job.dedupeKey,
          resource: {
            siteId: job.resource.siteId,
            findingId: job.resource.findingId,
            quarantineRecordId: job.resource.quarantineRecordId,
            scanJobId: job.resource.scanJobId,
            relativePath: job.resource.relativePath,
            verdict: job.resource.verdict,
            status: job.resource.status,
          },
        },
        secret,
      );

      if (ep.kind === "webhook") {
        if (!ep.url || !ep.url.startsWith("https://")) {
          throw new Error("webhook_requires_https");
        }
        await deliverWebhook(ep.url, signed.body, signed.headers);
      } else if (ep.kind === "email") {
        if (!ep.emailTo) throw new Error("email_missing_to");
        await deliverEmail(
          ep.emailTo,
          `LEAVS ${job.event}`,
          `event=${job.event}\ndedupe=${job.dedupeKey}\nresource=${JSON.stringify(signed.payload.resource)}`,
        );
      } else {
        throw new Error("unknown_endpoint_kind");
      }

      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: { status: "sent", attempts: { increment: 1 } },
      });
      await prisma.auditLog.create({
        data: {
          tenantId: job.tenantId,
          actorType: "system",
          action: "notification.sent",
          targetType: "notification_endpoint",
          targetId: ep.id,
          metadata: {
            event: job.event,
            dedupeKey: job.dedupeKey,
            kind: ep.kind,
            mode: "inline",
          },
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "unknown";
      const skipped = message.includes("unconfigured") || message.includes("smtp_not_wired");
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: skipped ? "skipped" : "failed",
          attempts: { increment: 1 },
          lastError: message.slice(0, 500),
        },
      });
      await prisma.auditLog.create({
        data: {
          tenantId: job.tenantId,
          actorType: "system",
          action: skipped ? "notification.skipped_unconfigured" : "notification.failed",
          targetType: "notification_endpoint",
          targetId: ep.id,
          metadata: { event: job.event, error: message.slice(0, 200), mode: "inline" },
        },
      });
    }
  }
}
