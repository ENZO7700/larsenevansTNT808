import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { encryptString, hashSecret, randomToken } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { writeAudit } from "@/lib/audit";
import { jsonError, jsonOk } from "@/lib/http";

const Body = z.object({
  code: z.string().min(6).max(32),
  agentVersion: z.string().optional(),
  phpVersion: z.string().optional(),
  wordpressVersion: z.string().optional(),
  siteUrl: z.string().url().optional(),
});

/**
 * One-time pairing: agent presents short-lived code, receives siteId + siteSecret.
 * No HMAC yet (site secret is issued here).
 */
export async function POST(req: NextRequest) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return jsonError(400, "invalid_request");
  }

  const codeHash = hashSecret(body.code.toUpperCase());
  const site = await prisma.site.findFirst({
    where: {
      pairingCodeHash: codeHash,
      pairingExpiresAt: { gt: new Date() },
    },
  });
  if (!site) {
    // generic error
    return jsonError(401, "unauthorized");
  }

  const siteSecret = randomToken(32);
  const env = getEnv();

  await prisma.site.update({
    where: { id: site.id },
    data: {
      siteSecretHash: hashSecret(siteSecret),
      siteSecretEnc: encryptString(siteSecret, env.ENCRYPTION_MASTER_KEY),
      pairingCodeHash: null,
      pairingExpiresAt: null,
      agentVersion: body.agentVersion,
      phpVersion: body.phpVersion,
      wordpressVersion: body.wordpressVersion,
      siteUrl: body.siteUrl,
      lastHeartbeatAt: new Date(),
    },
  });

  await writeAudit({
    tenantId: site.tenantId,
    actorType: "agent",
    actorId: site.id,
    action: "site.paired",
    targetType: "site",
    targetId: site.id,
  });

  return jsonOk({
    siteId: site.id,
    siteSecret,
    controlPlaneBaseUrl: env.PUBLIC_BASE_URL,
    message: "Store siteSecret in environment or wp-config.php; avoid options if possible.",
  });
}
