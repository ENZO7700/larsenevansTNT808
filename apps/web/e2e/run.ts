/**
 * LEAVS end-to-end dev path (API-level + finding detail HTML).
 *
 * Flow: login → create site → pairing code → mock agent (pair / jobs / events /
 * findings) → enrichment (inline deterministic triage if no worker) → UI.
 *
 * Usage: pnpm e2e
 * Optional: E2E_BASE_URL=http://127.0.0.1:3000 pnpm e2e  (reuse running server)
 */
import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { agentHmacHeaders } from "./hmac.js";
import { loadInertFinding } from "./fixtures.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "../../..");
const webRoot = join(here, "..");

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq);
    let val = trimmed.slice(eq + 1);
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvFile(join(repoRoot, ".env"));
loadEnvFile(join(webRoot, ".env"));

const PORT = Number(process.env.E2E_PORT || 3100);
const BASE = process.env.E2E_BASE_URL || `http://127.0.0.1:${PORT}`;
const SEED_EMAIL = process.env.SEED_ADMIN_EMAIL;
const SEED_PASSWORD = process.env.SEED_ADMIN_PASSWORD;

type Json = Record<string, unknown>;

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`E2E assert failed: ${msg}`);
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env ${name} for E2E`);
  return v;
}

class CookieJar {
  private cookies = new Map<string, string>();

  store(res: Response) {
    const getSetCookie = (
      res.headers as Headers & { getSetCookie?: () => string[] }
    ).getSetCookie;
    const raw = typeof getSetCookie === "function" ? getSetCookie.call(res.headers) : [];
    for (const line of raw) {
      const [pair] = line.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.cookies.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
    if (raw.length === 0) {
      const single = res.headers.get("set-cookie");
      if (single) {
        const [pair] = single.split(";");
        const eq = pair.indexOf("=");
        if (eq > 0) this.cookies.set(pair.slice(0, eq), pair.slice(eq + 1));
      }
    }
  }

  header(): string | undefined {
    if (this.cookies.size === 0) return undefined;
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function http(
  method: string,
  path: string,
  opts: {
    jar?: CookieJar;
    body?: unknown;
    headers?: Record<string, string>;
    rawBody?: string;
  } = {},
): Promise<{ status: number; json: Json; text: string }> {
  const rawBody =
    opts.rawBody ??
    (opts.body !== undefined ? JSON.stringify(opts.body) : undefined);
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (rawBody !== undefined && !headers["content-type"]) {
    headers["content-type"] = "application/json";
  }
  const cookie = opts.jar?.header();
  if (cookie) headers.cookie = cookie;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: rawBody,
    redirect: "manual",
  });
  opts.jar?.store(res);
  const text = await res.text();
  let json: Json = {};
  try {
    json = text ? (JSON.parse(text) as Json) : {};
  } catch {
    json = {};
  }
  return { status: res.status, json, text };
}

async function waitForHealth(timeoutMs = 120_000) {
  const start = Date.now();
  let last = "";
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      const j = (await r.json()) as Json;
      last = JSON.stringify(j);
      if (r.ok && j.status === "ok" && j.db === "ok") return;
    } catch (err) {
      last = err instanceof Error ? err.message : "fetch_failed";
    }
    await delay(1000);
  }
  throw new Error(`Health not ready at ${BASE}: ${last}`);
}

function spawnWeb(): ChildProcess {
  return spawn("pnpm", ["exec", "next", "dev", "--hostname", "127.0.0.1", "--port", String(PORT)], {
    cwd: webRoot,
    env: {
      ...process.env,
      PORT: String(PORT),
      PUBLIC_BASE_URL: BASE,
      MISTRAL_API_KEY: "",
      THREAT_INTEL_MODE: "disabled",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function enrichInline(params: {
  tenantId: string;
  findingId: string;
  scanJobId: string;
}) {
  // Ensure worker env parse succeeds even if Redis daemon is down
  if (!process.env.REDIS_URL) process.env.REDIS_URL = "redis://127.0.0.1:6379";
  process.env.MISTRAL_API_KEY = "";
  process.env.THREAT_INTEL_MODE = "disabled";
  const { enrichFinding } = await import(
    /* webpackIgnore: true */ "../../worker/src/enrich.ts"
  );
  await enrichFinding(params);
}

async function runFlow() {
  requireEnv("DATABASE_URL");
  requireEnv("DATABASE_URL_UNPOOLED");
  requireEnv("SESSION_SECRET");
  requireEnv("ENCRYPTION_MASTER_KEY");
  assert(
    Boolean(SEED_EMAIL && SEED_PASSWORD),
    "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD required",
  );

  const jar = new CookieJar();
  const siteName = `e2e-${Date.now()}`;

  const login = await http("POST", "/api/v1/auth/login", {
    jar,
    body: { email: SEED_EMAIL, password: SEED_PASSWORD },
  });
  assert(login.status === 200, `login status ${login.status} ${login.text}`);
  assert(login.json.ok === true, "login ok");
  assert(jar.header()?.includes("leavs_session"), "session cookie set");

  const created = await http("POST", "/api/v1/sites", {
    jar,
    body: {
      name: siteName,
      siteUrl: "https://e2e.example.test",
      operationalMode: "report_only",
    },
  });
  assert(created.status === 201, `create site ${created.status} ${created.text}`);
  const siteId = String(created.json.id);

  const pairCodeRes = await http("POST", `/api/v1/sites/${siteId}/pair`, { jar });
  assert(pairCodeRes.status === 200, `pair code ${pairCodeRes.status}`);
  const code = String(pairCodeRes.json.code);

  const paired = await http("POST", "/agent/v1/pair", {
    body: {
      code,
      agentVersion: "1.0.0-e2e",
      phpVersion: "8.2.0",
      wordpressVersion: "6.7.0",
      siteUrl: "https://e2e.example.test",
    },
  });
  assert(paired.status === 200, `agent pair ${paired.status} ${paired.text}`);
  assert(paired.json.siteId === siteId, "paired siteId matches");
  const siteSecret = String(paired.json.siteSecret);

  const bad = await http("GET", "/agent/v1/jobs/next", {
    headers: agentHmacHeaders({
      method: "GET",
      path: "/agent/v1/jobs/next",
      body: "",
      siteId,
      siteSecret: "not-the-real-secret-value-xxxxxx",
    }),
  });
  assert(bad.status === 401, "bad HMAC rejected");

  const scan = await http("POST", `/api/v1/sites/${siteId}/scan-jobs`, {
    jar,
    body: { profile: "quick" },
  });
  assert(scan.status === 201, `scan job ${scan.status} ${scan.text}`);
  const scanJobId = String(scan.json.id);

  const next = await http("GET", "/agent/v1/jobs/next?agentVersion=1.0.0-e2e", {
    headers: agentHmacHeaders({
      method: "GET",
      path: "/agent/v1/jobs/next",
      body: "",
      siteId,
      siteSecret,
    }),
  });
  assert(next.status === 200, `jobs/next ${next.status}`);
  const job = next.json.job as Json | null;
  assert(job && job.type === "scan", "scan job assigned");
  assert(job.jobId === scanJobId, "payload jobId is scan job");

  const eventPath = `/agent/v1/jobs/${scanJobId}/events`;
  const eventBody = JSON.stringify({
    eventType: "progress",
    message: "e2e scan progress",
    progress: { processed: 1, percent: 10 },
    occurredAt: new Date().toISOString(),
    idempotencyKey: `e2e-progress-${scanJobId}`,
  });
  const ev1 = await http("POST", eventPath, {
    headers: {
      ...agentHmacHeaders({
        method: "POST",
        path: eventPath,
        body: eventBody,
        siteId,
        siteSecret,
      }),
      "content-type": "application/json",
    },
    rawBody: eventBody,
  });
  assert(ev1.status === 200, `event1 ${ev1.status}`);

  const ev2 = await http("POST", eventPath, {
    headers: {
      ...agentHmacHeaders({
        method: "POST",
        path: eventPath,
        body: eventBody,
        siteId,
        siteSecret,
      }),
      "content-type": "application/json",
    },
    rawBody: eventBody,
  });
  assert(ev2.status === 200, `event2 ${ev2.status}`);
  assert(ev2.json.duplicate === true, "idempotent event duplicate");

  const inert = loadInertFinding("directEval");
  const findingKey = `e2e-${randomUUID()}`;
  const batchBody = JSON.stringify({
    jobId: scanJobId,
    batchId: randomUUID(),
    isFinal: true,
    findings: [
      {
        clientFindingKey: findingKey,
        relativePath: inert.relativePath,
        sha256: inert.sha256,
        fileSize: Buffer.byteLength(inert.source, "utf8"),
        category: "suspicious_code",
        suggestedVerdict: "suspicious",
        score: 55,
        evidence: [
          {
            kind: inert.kind,
            ruleId: inert.ruleId,
            ruleVersion: "1.0.0",
            status: "verified",
            message: "Inert fixture: direct eval() call (test only)",
            snippet: inert.snippet,
          },
        ],
      },
    ],
  });
  const batchPath = "/agent/v1/findings/batch";
  const batch1 = await http("POST", batchPath, {
    headers: {
      ...agentHmacHeaders({
        method: "POST",
        path: batchPath,
        body: batchBody,
        siteId,
        siteSecret,
      }),
      "content-type": "application/json",
    },
    rawBody: batchBody,
  });
  assert(batch1.status === 200, `batch1 ${batch1.status} ${batch1.text}`);
  assert(batch1.json.created === 1, `created=1 got ${String(batch1.json.created)}`);

  const batch2 = await http("POST", batchPath, {
    headers: {
      ...agentHmacHeaders({
        method: "POST",
        path: batchPath,
        body: batchBody,
        siteId,
        siteSecret,
      }),
      "content-type": "application/json",
    },
    rawBody: batchBody,
  });
  assert(batch2.status === 200, `batch2 ${batch2.status}`);
  assert(batch2.json.created === 0, "idempotent finding skip");

  const otherSite = randomUUID();
  const cross = await http("POST", batchPath, {
    headers: {
      ...agentHmacHeaders({
        method: "POST",
        path: batchPath,
        body: batchBody,
        siteId: otherSite,
        siteSecret,
      }),
      "content-type": "application/json",
    },
    rawBody: batchBody,
  });
  assert(cross.status === 401, "unknown site HMAC rejected");

  const list = await http("GET", "/api/v1/findings", { jar });
  assert(list.status === 200, "findings list");
  const findings = (list.json.findings as Json[]) ?? [];
  const finding = findings.find((f) => f.relativePath === inert.relativePath);
  assert(finding, "finding listed");
  const findingId = String(finding.id);

  const prisma = new PrismaClient();
  const row = await prisma.finding.findUnique({ where: { id: findingId } });
  assert(row, "finding row");
  await enrichInline({
    tenantId: row.tenantId,
    findingId,
    scanJobId,
  });
  await prisma.$disconnect();

  let detail = await http("GET", `/api/v1/findings/${findingId}`, { jar });
  assert(detail.status === 200, "finding detail");
  const ai = (detail.json.finding as Json)?.aiTriage as Json | undefined;
  assert(ai && typeof ai.summary === "string", "aiTriage present");
  assert(ai.needs_human_review === true, "needs_human_review invariant");
  const meta = ai._meta as Json | undefined;
  assert(meta?.source === "fallback", `expected fallback triage, got ${String(meta?.source)}`);

  const evidence = (detail.json.finding as Json).evidence as Json[];
  assert(Array.isArray(evidence) && evidence.length >= 1, "evidence array");
  assert(
    evidence.some((e) => e.ruleId === inert.ruleId),
    "evidence ruleId from inert fixture",
  );

  const page = await http("GET", `/dashboard/findings/${findingId}`, { jar });
  assert(page.status === 200, `UI status ${page.status}`);
  assert(page.text.includes("Evidence"), "UI Evidence section");
  assert(
    page.text.includes(inert.ruleId) || page.text.includes(String(inert.kind)),
    "UI rule",
  );
  assert(page.text.includes("AI triage"), "UI AI triage section");
  assert(page.text.includes("needs human review"), "UI human review");
  assert(page.text.includes("Deterministic summary"), "UI deterministic summary");

  const doneBody = JSON.stringify({
    eventType: "completed",
    message: "e2e complete",
    occurredAt: new Date().toISOString(),
    idempotencyKey: `e2e-done-${scanJobId}`,
  });
  const done = await http("POST", eventPath, {
    headers: {
      ...agentHmacHeaders({
        method: "POST",
        path: eventPath,
        body: doneBody,
        siteId,
        siteSecret,
      }),
      "content-type": "application/json",
    },
    rawBody: doneBody,
  });
  assert(done.status === 200, "completed event");

  console.log(
    JSON.stringify({
      ok: true,
      base: BASE,
      siteId,
      scanJobId,
      findingId,
      triageSource: meta?.source ?? "unknown",
      operationalMode: "report_only",
    }),
  );
}

async function main() {
  const external = Boolean(process.env.E2E_BASE_URL);
  let child: ChildProcess | null = null;

  try {
    if (!external) {
      console.log(`E2E starting Next.js on ${BASE} …`);
      child = spawnWeb();
      let bootLog = "";
      child.stdout?.on("data", (d) => {
        bootLog += String(d);
      });
      child.stderr?.on("data", (d) => {
        bootLog += String(d);
      });
      try {
        await waitForHealth();
      } catch (err) {
        console.error("Boot log (tail):\n", bootLog.slice(-4000));
        throw err;
      }
    } else {
      await waitForHealth(30_000);
    }
    await runFlow();
  } finally {
    if (child && !child.killed) {
      child.kill("SIGTERM");
      await delay(800);
      if (!child.killed) child.kill("SIGKILL");
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack ?? err.message : err);
  process.exit(1);
});
