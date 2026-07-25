import { Worker } from "bullmq";
import { Redis } from "ioredis";
import { getWorkerEnv } from "./env.js";
import { enrichFinding } from "./enrich.js";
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
  }),
);

const worker = new Worker(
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

worker.on("failed", (job, err) => {
  console.error(
    JSON.stringify({
      msg: "job_failed",
      jobId: job?.id,
      error: err.message,
    }),
  );
});

worker.on("completed", (job) => {
  console.log(JSON.stringify({ msg: "job_completed", jobId: job.id }));
});

async function shutdown() {
  await worker.close();
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
