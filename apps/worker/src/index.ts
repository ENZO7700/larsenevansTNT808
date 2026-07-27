import { Worker } from "bullmq";
import { Redis } from "ioredis";
import { getWorkerEnv } from "./env.js";
import { enrichFinding } from "./enrich.js";
import { processNotification, type NotifyJob } from "./notifications.js";
import { prisma } from "./db.js";

const env = getWorkerEnv();

const connection = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
});

console.log(
  JSON.stringify({
    msg: "leavs-worker starting",
    threatIntelMode: env.THREAT_INTEL_MODE,
    mistralConfigured: Boolean(env.MISTRAL_API_KEY),
    resendConfigured: Boolean(env.RESEND_API_KEY),
  }),
);

const enrichWorker = new Worker(
  "finding-enrichment",
  async (job) => {
    const data = job.data as {
      tenantId: string;
      findingId: string;
      scanJobId: string;
    };
    await enrichFinding(data);
  },
  { connection, concurrency: 4 },
);

const notifyWorker = new Worker(
  "notifications",
  async (job) => {
    await processNotification(job.data as NotifyJob);
  },
  { connection, concurrency: 2 },
);

function onFailed(label: string) {
  return (job: { id?: string } | undefined, err: Error) => {
    console.error(
      JSON.stringify({
        msg: `${label}_failed`,
        jobId: job?.id,
        error: err.message,
      }),
    );
  };
}

enrichWorker.on("failed", onFailed("enrich"));
notifyWorker.on("failed", onFailed("notify"));
enrichWorker.on("completed", (job) => {
  console.log(JSON.stringify({ msg: "enrich_completed", jobId: job.id }));
});
notifyWorker.on("completed", (job) => {
  console.log(JSON.stringify({ msg: "notify_completed", jobId: job.id }));
});

async function shutdown() {
  await enrichWorker.close();
  await notifyWorker.close();
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
