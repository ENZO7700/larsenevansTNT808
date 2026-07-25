import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { buildCanonicalRequest } from "@leavs/contracts";

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function randomUuid(): string {
  return randomBytes(16).toString("hex").replace(
    /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
    "$1-$2-$3-$4-$5",
  );
}

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) {
    return false;
  }
  return timingSafeEqual(ba, bb);
}

function deriveKey(master: string): Buffer {
  // AES-256 key from master material
  return scryptSync(master, "leavs-v1", 32);
}

export function encryptString(plaintext: string, masterKey: string): string {
  const key = deriveKey(masterKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64url");
}

export function decryptString(payload: string, masterKey: string): string {
  const buf = Buffer.from(payload, "base64url");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const key = deriveKey(masterKey);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function signHmacSha256(canonical: string, secret: string): string {
  return createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
}

export function verifyAgentSignature(params: {
  method: string;
  path: string;
  body: Buffer | string;
  timestamp: string;
  nonce: string;
  siteId: string;
  signature: string;
  secret: string;
  windowSec: number;
  nowSec?: number;
}): { ok: true } | { ok: false; reason: string } {
  const now = params.nowSec ?? Math.floor(Date.now() / 1000);
  const ts = Number(params.timestamp);
  if (!Number.isFinite(ts)) {
    return { ok: false, reason: "invalid_timestamp" };
  }
  if (Math.abs(now - ts) > params.windowSec) {
    return { ok: false, reason: "timestamp_out_of_window" };
  }
  const bodyBuf = typeof params.body === "string" ? Buffer.from(params.body) : params.body;
  const contentHash = bodyBuf.length === 0 ? "" : sha256Hex(bodyBuf);

  const canonical = buildCanonicalRequest({
    method: params.method,
    path: params.path,
    contentSha256: contentHash,
    timestamp: params.timestamp,
    nonce: params.nonce,
    siteId: params.siteId,
  });
  const expected = signHmacSha256(canonical, params.secret).toLowerCase();
  const got = params.signature.toLowerCase();
  if (!constantTimeEqual(expected, got)) {
    return { ok: false, reason: "bad_signature" };
  }
  return { ok: true };
}

export function generatePairingCode(): string {
  // short one-time code for operators: 8 chars base32-ish
  return randomBytes(5).toString("hex").toUpperCase();
}
