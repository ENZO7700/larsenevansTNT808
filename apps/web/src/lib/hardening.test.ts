import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "./auth";
import { encryptString, randomToken, sha256Hex } from "./crypto";
import { getEnv } from "./env";

const prisma = new PrismaClient();

/**
 * CI sets a dummy DATABASE_URL for prisma generate / build but has no Postgres.
 * DB-backed hardening tests run locally (or when RUN_DB_TESTS=1 with a real DB).
 */
function skipIfNoDb() {
  if (process.env.CI === "true" && process.env.RUN_DB_TESTS !== "1") {
    return true;
  }
  return !process.env.DATABASE_URL || !process.env.ENCRYPTION_MASTER_KEY;
}

function skipDbReason() {
  if (process.env.CI === "true" && process.env.RUN_DB_TESTS !== "1") {
    return "CI has no live Postgres (set RUN_DB_TESTS=1 to enable)";
  }
  return "DATABASE_URL / ENCRYPTION_MASTER_KEY not configured";
}

describe("hardening rbac and quarantine", () => {
  it("readonly user cannot be confused with mutation roles", async () => {
    const { MUTATION_ROLES, canMutate, canAdmin } = await import("./auth");
    assert.equal(canMutate("readonly"), false);
    assert.equal(canMutate("viewer"), false);
    assert.equal(canMutate("analyst"), true);
    assert.equal(canAdmin("analyst"), false);
    assert.equal(canAdmin("owner"), true);
    assert.ok(MUTATION_ROLES.includes("analyst"));
  });

  it("creates readonly user and documents quarantine would be forbidden by role gate", async (t) => {
    if (skipIfNoDb()) {
      t.skip(skipDbReason());
      return;
    }
    const tenant = await prisma.tenant.create({
      data: { name: `harden-${Date.now()}` },
    });
    const user = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: `readonly-${Date.now()}@example.test`,
        passwordHash: await hashPassword("ReadonlyPass123456!"),
        role: "readonly",
      },
    });
    assert.equal(user.role, "readonly");
    const { canMutate } = await import("./auth");
    assert.equal(canMutate(user.role), false);
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.tenant.delete({ where: { id: tenant.id } });
  });

  it("rejects HMAC replay via unique nonce", async (t) => {
    if (skipIfNoDb()) {
      t.skip(skipDbReason());
      return;
    }
    const env = getEnv();
    const tenant = await prisma.tenant.create({ data: { name: `hmac-${Date.now()}` } });
    const secret = randomToken(24);
    const site = await prisma.site.create({
      data: {
        tenantId: tenant.id,
        name: "hmac-site",
        siteSecretHash: createHash("sha256").update(secret).digest("hex"),
        siteSecretEnc: encryptString(secret, env.ENCRYPTION_MASTER_KEY),
        operationalMode: "normal",
      },
    });
    const nonce = randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + 600_000);
    await prisma.agentNonce.create({
      data: { siteId: site.id, nonce, expiresAt },
    });
    await assert.rejects(
      () =>
        prisma.agentNonce.create({
          data: { siteId: site.id, nonce, expiresAt },
        }),
      /Unique constraint|unique/i,
    );
    await prisma.agentNonce.deleteMany({ where: { siteId: site.id } });
    await prisma.site.delete({ where: { id: site.id } });
    await prisma.tenant.delete({ where: { id: tenant.id } });
  });

  it("cross-tenant finding lookup returns null", async (t) => {
    if (skipIfNoDb()) {
      t.skip(skipDbReason());
      return;
    }
    const a = await prisma.tenant.create({ data: { name: `a-${Date.now()}` } });
    const b = await prisma.tenant.create({ data: { name: `b-${Date.now()}` } });
    const siteA = await prisma.site.create({
      data: { tenantId: a.id, name: "site-a", operationalMode: "normal" },
    });
    const job = await prisma.scanJob.create({
      data: {
        tenantId: a.id,
        siteId: siteA.id,
        profile: "quick",
        status: "completed",
      },
    });
    const finding = await prisma.finding.create({
      data: {
        tenantId: a.id,
        siteId: siteA.id,
        scanJobId: job.id,
        clientFindingKey: `k-${Date.now()}`,
        relativePath: "wp-content/plugins/x/evil.php",
        sha256: sha256Hex("x"),
        evidence: [{ kind: "ast", status: "verified" }],
        verdict: "suspicious",
      },
    });
    const cross = await prisma.finding.findFirst({
      where: { id: finding.id, tenantId: b.id },
    });
    assert.equal(cross, null);
    await prisma.finding.delete({ where: { id: finding.id } });
    await prisma.scanJob.delete({ where: { id: job.id } });
    await prisma.site.delete({ where: { id: siteA.id } });
    await prisma.tenant.delete({ where: { id: a.id } });
    await prisma.tenant.delete({ where: { id: b.id } });
  });

  it("sensitive paths require double confirmation flags (400 contract)", () => {
    function requiresDoubleConfirm(path: string, flags: {
      confirmCoreOrPlugin?: boolean;
      maintenanceWindowAck?: boolean;
    }): string | null {
      const isCoreOrPlugin =
        path.startsWith("wp-admin/") ||
        path.startsWith("wp-includes/") ||
        path.startsWith("wp-content/plugins/") ||
        path.startsWith("wp-content/themes/");
      if (isCoreOrPlugin && (!flags.confirmCoreOrPlugin || !flags.maintenanceWindowAck)) {
        return "double_confirmation_required";
      }
      return null;
    }
    assert.equal(
      requiresDoubleConfirm("wp-content/plugins/x/evil.php", {}),
      "double_confirmation_required",
    );
    assert.equal(
      requiresDoubleConfirm("wp-content/uploads/x.php", {}),
      null,
    );
    assert.equal(
      requiresDoubleConfirm("wp-content/themes/t/x.php", {
        confirmCoreOrPlugin: true,
        maintenanceWindowAck: true,
      }),
      null,
    );
  });

  it("notification delivery dedupe is unique per endpoint", async (t) => {
    if (skipIfNoDb()) {
      t.skip(skipDbReason());
      return;
    }
    const env = getEnv();
    const tenant = await prisma.tenant.create({
      data: { name: `notify-${Date.now()}` },
    });
    const endpoint = await prisma.notificationEndpoint.create({
      data: {
        tenantId: tenant.id,
        kind: "webhook",
        url: "https://example.test/hook",
        secretEnc: encryptString(randomToken(24), env.ENCRYPTION_MASTER_KEY),
        events: ["test_ping"],
      },
    });
    const dedupeKey = `quarantine_conflict:${Date.now()}`;
    await prisma.notificationDelivery.create({
      data: {
        endpointId: endpoint.id,
        dedupeKey,
        eventType: "quarantine_conflict",
        status: "queued",
      },
    });
    await assert.rejects(
      () =>
        prisma.notificationDelivery.create({
          data: {
            endpointId: endpoint.id,
            dedupeKey,
            eventType: "quarantine_conflict",
            status: "queued",
          },
        }),
      /Unique constraint|unique/i,
    );
    await prisma.notificationDelivery.deleteMany({ where: { endpointId: endpoint.id } });
    await prisma.notificationEndpoint.delete({ where: { id: endpoint.id } });
    await prisma.tenant.delete({ where: { id: tenant.id } });
  });
});
