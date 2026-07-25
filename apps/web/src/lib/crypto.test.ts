import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  constantTimeEqual,
  encryptString,
  decryptString,
  sha256Hex,
  signHmacSha256,
  verifyAgentSignature,
} from "./crypto.js";
import { buildCanonicalRequest } from "@leavs/contracts";

describe("crypto", () => {
  it("roundtrips encryption", () => {
    const master = "a".repeat(32);
    const enc = encryptString("site-secret-value", master);
    assert.equal(decryptString(enc, master), "site-secret-value");
  });

  it("constant time equal", () => {
    assert.equal(constantTimeEqual("abc", "abc"), true);
    assert.equal(constantTimeEqual("abc", "abd"), false);
  });

  it("verifies agent hmac", () => {
    const secret = "site-secret";
    const siteId = "00000000-0000-4000-8000-000000000001";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = "nonce-value-123456";
    const body = "";
    const contentSha256 = body ? sha256Hex(body) : "";
    const canonical = buildCanonicalRequest({
      method: "GET",
      path: "/agent/v1/jobs/next",
      contentSha256,
      timestamp,
      nonce,
      siteId,
    });
    const signature = signHmacSha256(canonical, secret);
    const ok = verifyAgentSignature({
      method: "GET",
      path: "/agent/v1/jobs/next",
      body,
      timestamp,
      nonce,
      siteId,
      signature,
      secret,
      windowSec: 300,
    });
    assert.equal(ok.ok, true);
  });
});
