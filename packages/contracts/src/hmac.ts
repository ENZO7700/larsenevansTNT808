/**
 * Canonical HMAC signing helpers shared by control plane tests and docs.
 * Production signing uses Node crypto in apps; PHP agent mirrors this format.
 *
 * Canonical string:
 *   METHOD\n
 *   PATH\n
 *   CONTENT_SHA256\n
 *   TIMESTAMP\n
 *   NONCE\n
 *   SITE_ID
 */

export function buildCanonicalRequest(params: {
  method: string;
  path: string;
  contentSha256: string;
  timestamp: string;
  nonce: string;
  siteId: string;
}): string {
  const method = params.method.toUpperCase();
  const path = params.path.startsWith("/") ? params.path : `/${params.path}`;
  return [
    method,
    path,
    params.contentSha256 || "",
    params.timestamp,
    params.nonce,
    params.siteId,
  ].join("\n");
}

export function isTimestampWithinWindow(
  timestampSec: number,
  nowSec: number,
  windowSec: number,
): boolean {
  return Math.abs(nowSec - timestampSec) <= windowSec;
}
