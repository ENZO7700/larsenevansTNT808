import { Queue } from "bullmq";
import { Redis } from "ioredis";
import type { NotificationEvent } from "@leavs/contracts";
import { getEnv } from "./env";

let connection: Redis | null = null;
let enrichmentQueue: Queue | null = null;
let notificationQueue: Queue | null = null;

export function getRedis(): Redis {
  if (!connection) {
    connection = new Redis(getEnv().REDIS_URL, {
      maxRetriesPerRequest: null,
    });
  }
  return connection;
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
    await getEnrichmentQueue().add("enrich", params, { jobId: `enrich-${params.findingId}` });
  } catch (err) {
    console.error("queue_enqueue_failed", err instanceof Error ? err.message : "unknown");
  }
}

export type NotifyJobPayload = {
  tenantId: string;
  event: NotificationEvent;
  dedupeKey: string;
  resource: Record<string, string | undefined>;
};

export async function enqueueNotification(params: NotifyJobPayload): Promise<void> {
  try {
    await getNotificationQueue().add("notify", params, {
      jobId: `notify-${params.dedupeKey}`.slice(0, 120),
    });
  } catch (err) {
    console.error("notification_enqueue_failed", err instanceof Error ? err.message : "unknown");
  }
}
