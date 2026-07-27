import { Queue } from "bullmq";
import { Redis } from "ioredis";
import type { NotificationEvent } from "@leavs/contracts";
import { getEnv } from "./env";
import { deliverNotificationsInline, type NotifyJobPayload } from "./notify-deliver";

let connection: Redis | null = null;
let enrichmentQueue: Queue | null = null;
let notificationQueue: Queue | null = null;

function resolveRedisUrl(): string {
  const env = getEnv();
  // Prefer marketplace / Upstash aliases when REDIS_URL is still localhost on Vercel
  const candidates = [
    process.env.REDIS_URL,
    process.env.KV_URL,
    process.env.UPSTASH_REDIS_URL,
    env.REDIS_URL,
  ].filter(Boolean) as string[];
  for (const url of candidates) {
    if (process.env.VERCEL && /localhost|127\.0\.0\.1/.test(url)) continue;
    return url;
  }
  return env.REDIS_URL;
}

/** True when queue cannot reach a real Redis from this runtime. */
export function shouldInlineNotifications(): boolean {
  if (process.env.INLINE_NOTIFICATIONS === "1") return true;
  if (!process.env.VERCEL) return false;
  const url = resolveRedisUrl();
  return /localhost|127\.0\.0\.1/.test(url);
}

export function getRedis(): Redis {
  if (!connection) {
    const url = resolveRedisUrl();
    connection = new Redis(url, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      enableOfflineQueue: false,
      connectTimeout: 5_000,
      ...(url.startsWith("rediss://") ? { tls: {} } : {}),
    });
    connection.on("error", (err) => {
      console.error("redis_error", err.message);
    });
  }
  return connection;
}

async function withRedisQueue<T>(fn: () => Promise<T>): Promise<T> {
  const redis = getRedis();
  if (redis.status !== "ready" && redis.status !== "connecting") {
    await redis.connect().catch((err) => {
      throw new Error(`redis_connect_failed:${err instanceof Error ? err.message : "unknown"}`);
    });
  }
  return fn();
}

export function getEnrichmentQueue(): Queue {
  if (!enrichmentQueue) {
    enrichmentQueue = new Queue("finding-enrichment", {
      connection: getRedis(),
      defaultJobOptions: {
        removeOnComplete: 1000,
        removeOnFail: 5000,
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
      },
    });
  }
  return enrichmentQueue;
}

export function getNotificationQueue(): Queue {
  if (!notificationQueue) {
    notificationQueue = new Queue("notifications", {
      connection: getRedis(),
      defaultJobOptions: {
        removeOnComplete: 1000,
        removeOnFail: 5000,
        attempts: 5,
        backoff: { type: "exponential", delay: 3000 },
      },
    });
  }
  return notificationQueue;
}

export async function enqueueFindingEnrichment(params: {
  tenantId: string;
  findingId: string;
  scanJobId: string;
}): Promise<void> {
  try {
    if (shouldInlineNotifications()) {
      // Enrichment needs worker + Mistral; skip quietly on Vercel without Redis.
      console.info("enrich_skipped_no_redis");
      return;
    }
    await withRedisQueue(() =>
      getEnrichmentQueue().add("enrich", params, { jobId: `enrich-${params.findingId}` }),
    );
  } catch (err) {
    console.error("queue_enqueue_failed", err instanceof Error ? err.message : "unknown");
  }
}

export type { NotifyJobPayload };

export async function enqueueNotification(params: NotifyJobPayload): Promise<void> {
  try {
    if (shouldInlineNotifications()) {
      await deliverNotificationsInline(params);
      return;
    }
    await withRedisQueue(() =>
      getNotificationQueue().add("notify", params, {
        jobId: `notify-${params.dedupeKey}`.slice(0, 120),
      }),
    );
  } catch (err) {
    console.error("notification_enqueue_failed", err instanceof Error ? err.message : "unknown");
    // Last resort: inline delivery so pilot alerts still fire on Vercel
    try {
      await deliverNotificationsInline(params);
    } catch (inlineErr) {
      console.error(
        "notification_inline_failed",
        inlineErr instanceof Error ? inlineErr.message : "unknown",
      );
    }
  }
}

export async function pingRedis(): Promise<"ok" | "skipped" | "error"> {
  if (shouldInlineNotifications()) return "skipped";
  try {
    const redis = getRedis();
    if (redis.status !== "ready") await redis.connect();
    const pong = await redis.ping();
    return pong === "PONG" ? "ok" : "error";
  } catch {
    return "error";
  }
}
