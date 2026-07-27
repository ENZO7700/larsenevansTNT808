import { createHash, createHmac, randomBytes } from "node:crypto";
import { buildCanonicalRequest } from "@leavs/contracts";

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export function randomNonce(bytes = 16): string {
  return randomBytes(bytes).toString("hex");
}

/** Build LEAVS agent HMAC headers for a request. */
export function agentHmacHeaders(params: {
  method: string;
  path: string;
  body: string;
  siteId: string;
  siteSecret: string;
}): Record<string, string> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomNonce(16);
  const contentSha256 = params.body ? sha256Hex(params.body) : "";
  const canonical = buildCanonicalRequest({
    method: params.method,
    path: params.path,
    contentSha256,
    timestamp,
    nonce,
    siteId: params.siteId,
  });
  const signature = createHmac("sha256", params.siteSecret)
    .update(canonical, "utf8")
    .digest("hex");

  return {
    "x-leavs-site-id": params.siteId,
    "x-leavs-timestamp": timestamp,
    "x-leavs-nonce": nonce,
    "x-leavs-signature": signature,
    "x-leavs-content-sha256": contentSha256,
  };
}
