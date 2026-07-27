import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  NotificationPayloadSchema,
  buildNotifyCanonical,
  stripForbiddenNotificationFields,
  type NotificationEvent,
  type NotificationPayload,
} from "./notify.js";

export function sha256Hex(data: string): string {
  return createHash("sha256").update(data, "utf8").digest("hex");
}

export function signNotificationPayload(
  payload: Omit<NotificationPayload, "timestamp" | "nonce">,
  secret: string,
): { body: string; headers: Record<string, string>; payload: NotificationPayload } {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString("hex");
  const cleanedResource = stripForbiddenNotificationFields(
    payload.resource as unknown as Record<string, unknown>,
  );
  const full: NotificationPayload = NotificationPayloadSchema.parse({
    ...payload,
    resource: cleanedResource,
    timestamp,
    nonce,
  });
  const body = JSON.stringify(full);
  const canonical = buildNotifyCanonical({
    timestamp,
    nonce,
    bodySha256: sha256Hex(body),
    tenantId: full.tenantId,
  });
  const signature = createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
  return {
    body,
    payload: full,
    headers: {
      "content-type": "application/json",
      "x-leavs-notify-timestamp": timestamp,
      "x-leavs-notify-nonce": nonce,
      "x-leavs-notify-signature": signature,
      "x-leavs-notify-tenant-id": full.tenantId,
    },
  };
}

export function verifyNotificationSignature(params: {
  body: string;
  timestamp: string;
  nonce: string;
  tenantId: string;
  signature: string;
  secret: string;
  windowSec?: number;
}): boolean {
  const windowSec = params.windowSec ?? 300;
  const ts = Number(params.timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > windowSec) return false;
  const canonical = buildNotifyCanonical({
    timestamp: params.timestamp,
    nonce: params.nonce,
    bodySha256: sha256Hex(params.body),
    tenantId: params.tenantId,
  });
  const expected = createHmac("sha256", params.secret).update(canonical, "utf8").digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(params.signature);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function buildDedupeKey(event: NotificationEvent, parts: string[]): string {
  return [event, ...parts].join(":");
}
