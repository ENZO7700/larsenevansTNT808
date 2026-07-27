import {
  signNotificationPayload,
  type NotificationEvent,
} from "@leavs/contracts";
import { prisma } from "./db.js";
import { getWorkerEnv } from "./env.js";
import { decryptString } from "./crypto-lite.js";

export type NotifyJob = {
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
    if (!res.ok) {
      throw new Error(`webhook_http_${res.status}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

async function deliverEmail(to: string, subject: string, text: string) {
  const env = getWorkerEnv();
  if (env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || "leavs@notifications.local",
        to: [to],
        subject,
        text,
      }),
    });
    if (!res.ok) throw new Error(`resend_http_${res.status}`);
    return;
  }
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    // Fail closed without nodemailer dependency — require Resend for email in v1
    throw new Error("smtp_not_wired_use_resend");
  }
  throw new Error("email_unconfigured");
}

export async function processNotification(job: NotifyJob): Promise<void> {
  const env = getWorkerEnv();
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
      // unique dedupe — already sent/queued
      continue;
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
          actorType: "worker",
          action: "notification.sent",
          targetType: "notification_endpoint",
          targetId: ep.id,
          metadata: { event: job.event, dedupeKey: job.dedupeKey, kind: ep.kind },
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
          actorType: "worker",
          action: skipped ? "notification.skipped_unconfigured" : "notification.failed",
          targetType: "notification_endpoint",
          targetId: ep.id,
          metadata: { event: job.event, error: message.slice(0, 200) },
        },
      });
      if (!skipped) throw err;
    }
  }
}
