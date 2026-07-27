import { Prisma } from "@prisma/client";
import { prisma } from "./db.js";
import { getWorkerEnv } from "./env.js";
import { AbuseChProvider } from "./providers/abusech.js";
import { VirusTotalProvider } from "./providers/virustotal.js";
import { runMistralTriage } from "./mistral-triage.js";

export async function enrichFinding(params: {
  tenantId: string;
  findingId: string;
  scanJobId: string;
}): Promise<void> {
  const env = getWorkerEnv();
  const finding = await prisma.finding.findFirst({
    where: { id: params.findingId, tenantId: params.tenantId },
  });
  if (!finding) return;

  const evidence = (Array.isArray(finding.evidence) ? finding.evidence : []) as Array<{
    kind?: string;
    ruleId?: string;
    status?: string;
    message?: string;
    snippet?: string;
  }>;

  const providers = [new AbuseChProvider(env), new VirusTotalProvider(env)];
  const allVerdicts = (
    await Promise.all(
      providers.map((p) =>
        p.lookup({
          tenantId: params.tenantId,
          sha256: finding.sha256 ?? undefined,
        }),
      ),
    )
  ).flat();

  for (const v of allVerdicts) {
    try {
      await prisma.providerVerdictRow.upsert({
        where: {
          findingId_provider_observable: {
            findingId: finding.id,
            provider: v.provider,
            observable: v.observable,
          },
        },
        create: {
          findingId: finding.id,
          provider: v.provider,
          observable: v.observable,
          hash: v.hash,
          verdict: v.verdict,
          confidence: v.confidence,
          labels: v.labels,
          observedAt: v.observedAt ? new Date(v.observedAt) : undefined,
          expiresAt: v.expiresAt ? new Date(v.expiresAt) : undefined,
          licenseMode: v.licenseMode,
          sourceReference: v.sourceReference,
          rawDigest: v.rawDigest,
          status: v.status,
        },
        update: {
          verdict: v.verdict,
          confidence: v.confidence,
          labels: v.labels,
          status: v.status,
          sourceReference: v.sourceReference,
        },
      });
    } catch {
      // ignore unique races
    }
  }

  // Correlated score: malicious hash elevates; unavailable never lowers risk
  let score = finding.score ?? 40;
  let verdict = finding.verdict;
  for (const v of allVerdicts) {
    if (v.verdict === "malicious" && v.status === "verified") {
      score = Math.min(100, score + 35);
      verdict = "confirmed_malicious";
    } else if (v.verdict === "suspicious" && v.status === "verified") {
      score = Math.min(100, score + 15);
      if (verdict === "informational") verdict = "suspicious";
    }
  }

  const { triage, digest, source } = await runMistralTriage(env, {
    relativePath: finding.relativePath,
    verdict,
    score,
    evidence,
    providerLabels: allVerdicts.flatMap((v) => v.labels),
  });

  await prisma.finding.update({
    where: { id: finding.id },
    data: {
      score,
      verdict,
      aiTriage: {
        ...triage,
        _meta: { digest, source },
      } as unknown as Prisma.InputJsonValue,
    },
  });

  await prisma.auditLog.create({
    data: {
      tenantId: params.tenantId,
      actorType: "worker",
      action: "finding.enriched",
      targetType: "finding",
      targetId: finding.id,
      metadata: {
        providers: allVerdicts.map((v) => v.provider),
        triageSource: source,
        triageDigest: digest,
      },
    },
  });

  if (verdict === "high_risk" || verdict === "confirmed_malicious") {
    const { Queue } = await import("bullmq");
    const { Redis } = await import("ioredis");
    const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
    try {
      const q = new Queue("notifications", { connection: redis });
      const dedupeKey = `finding_high_risk:${finding.id}:${verdict}`;
      await q.add(
        "notify",
        {
          tenantId: params.tenantId,
          event: "finding_high_risk",
          dedupeKey,
          resource: {
            siteId: finding.siteId,
            findingId: finding.id,
            scanJobId: params.scanJobId,
            relativePath: finding.relativePath,
            verdict,
          },
        },
        { jobId: `notify-${dedupeKey}`.slice(0, 120) },
      );
      await q.close();
    } catch (err) {
      console.error("notify_enqueue_failed", err instanceof Error ? err.message : "unknown");
    } finally {
      redis.disconnect();
    }
  }

  const job = await prisma.scanJob.findUnique({ where: { id: params.scanJobId } });
  if (job && (job.status === "enriching" || job.status === "triaging")) {
    await prisma.scanJob.update({
      where: { id: job.id },
      data: { status: "completed", finishedAt: new Date() },
    });
  }
}
