import { prisma } from "./db";
import { decryptString, verifyAgentSignature } from "./crypto";
import { getEnv } from "./env";

export type AgentAuthContext = {
  siteId: string;
  tenantId: string;
  siteName: string;
};

/**
 * Authenticates outbound agent requests via site-scoped HMAC.
 * On any failure returns null — callers must respond with a generic error.
 */
export async function authenticateAgentRequest(params: {
  method: string;
  path: string;
  headers: Headers;
  body: string;
}): Promise<AgentAuthContext | null> {
  const env = getEnv();
  const siteId = params.headers.get("x-leavs-site-id");
  const timestamp = params.headers.get("x-leavs-timestamp");
  const nonce = params.headers.get("x-leavs-nonce");
  const signature = params.headers.get("x-leavs-signature");

  if (!siteId || !timestamp || !nonce || !signature) {
    return null;
  }

  const site = await prisma.site.findUnique({ where: { id: siteId } });
  if (!site || !site.siteSecretEnc) {
    return null;
  }

  let secret: string;
  try {
    secret = decryptString(site.siteSecretEnc, env.ENCRYPTION_MASTER_KEY);
  } catch {
    return null;
  }

  const verified = verifyAgentSignature({
    method: params.method,
    path: params.path,
    body: params.body,
    timestamp,
    nonce,
    siteId,
    signature,
    secret,
    windowSec: env.HMAC_TIMESTAMP_WINDOW_SEC,
  });
  if (!verified.ok) {
    return null;
  }

  // Replay protection: store nonce until window + reserve
  const expiresAt = new Date(Date.now() + (env.HMAC_TIMESTAMP_WINDOW_SEC + 60) * 1000);
  try {
    await prisma.agentNonce.create({
      data: {
        siteId,
        nonce,
        expiresAt,
      },
    });
  } catch {
    // unique violation = replay
    return null;
  }

  return {
    siteId: site.id,
    tenantId: site.tenantId,
    siteName: site.name,
  };
}
