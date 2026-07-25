import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { RelativePathSchema, Sha256Schema } from "./paths.js";
import { clipSnippet, redactSecrets } from "./redaction.js";
import { buildCanonicalRequest, isTimestampWithinWindow } from "./hmac.js";

describe("RelativePathSchema", () => {
  it("accepts relative paths", () => {
    assert.equal(RelativePathSchema.parse("wp-content/plugins/x.php"), "wp-content/plugins/x.php");
  });

  it("rejects traversal and absolute paths", () => {
    assert.throws(() => RelativePathSchema.parse("../etc/passwd"));
    assert.throws(() => RelativePathSchema.parse("/etc/passwd"));
    assert.throws(() => RelativePathSchema.parse("C:\\Windows\\system32"));
    assert.throws(() => RelativePathSchema.parse("foo\0bar"));
  });
});

describe("Sha256Schema", () => {
  it("accepts hex", () => {
    const h = "a".repeat(64);
    assert.equal(Sha256Schema.parse(h), h);
  });
});

describe("redaction", () => {
  it("redacts bearer and salts", () => {
    const s = redactSecrets("Authorization: Bearer abcdefghijklmnop");
    assert.ok(s.includes("[REDACTED]"));
    const salt = redactSecrets("define('AUTH_KEY', 'super-secret-value-here');");
    assert.ok(salt.includes("[REDACTED]"));
  });

  it("clips snippets", () => {
    const long = "x".repeat(500);
    assert.ok(clipSnippet(long).length <= 240);
  });
});

describe("hmac canonical", () => {
  it("builds stable string", () => {
    const c = buildCanonicalRequest({
      method: "get",
      path: "agent/v1/jobs/next",
      contentSha256: "",
      timestamp: "1710000000",
      nonce: "n1",
      siteId: "00000000-0000-4000-8000-000000000001",
    });
    assert.ok(c.startsWith("GET\n/agent/v1/jobs/next\n"));
  });

  it("timestamp window", () => {
    assert.equal(isTimestampWithinWindow(100, 150, 300), true);
    assert.equal(isTimestampWithinWindow(100, 500, 300), false);
  });
});
