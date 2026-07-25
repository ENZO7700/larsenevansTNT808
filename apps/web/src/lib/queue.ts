import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { getEnv } from "./env";

let connection: Redis | null = null;
let enrichmentQueue: Queue | null = null;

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

export async function enqueueFindingEnrichment(params: {
  tenantId: string;
  findingId: string;
  scanJobId: string;
}): Promise<void> {
  try {
    await getEnrichmentQueue().add(
      "enrich",
      params,
      { jobId: `enrich-${params.findingId}` },
    );
  } catch (err) {
    // Redis loss must not destroy authoritative records — log and continue
    console.error("queue_enqueue_failed", err instanceof Error ? err.message : "unknown");
  }
}
