import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  signNotificationPayload,
  verifyNotificationSignature,
  stripForbiddenNotificationFields,
  buildDedupeKey,
} from "@leavs/contracts";

describe("notifications", () => {
  it("signs and verifies webhook payload", () => {
    const secret = "test-notify-secret-value-32chars!!";
    const { body, headers, payload } = signNotificationPayload(
      {
        event: "quarantine_conflict",
        tenantId: "00000000-0000-4000-8000-000000000099",
        occurredAt: new Date().toISOString(),
        dedupeKey: "quarantine_conflict:abc",
        resource: {
          relativePath: "wp-content/plugins/x/y.php",
          status: "conflict",
        },
      },
      secret,
    );
    assert.equal(payload.event, "quarantine_conflict");
    assert.ok(headers["x-leavs-notify-signature"]);
    const ok = verifyNotificationSignature({
      body,
      timestamp: headers["x-leavs-notify-timestamp"],
      nonce: headers["x-leavs-notify-nonce"],
      tenantId: payload.tenantId,
      signature: headers["x-leavs-notify-signature"],
      secret,
    });
    assert.equal(ok, true);
  });

  it("redacts forbidden fields from resource-like objects", () => {
    const cleaned = stripForbiddenNotificationFields({
      relativePath: "a.php",
      snippet: "eval(1)",
      siteSecret: "nope",
      nested: { passwordHash: "x", verdict: "suspicious" },
    });
    assert.equal(cleaned.relativePath, "a.php");
    assert.equal(cleaned.snippet, undefined);
    assert.equal(cleaned.siteSecret, undefined);
    assert.deepEqual(cleaned.nested, { verdict: "suspicious" });
  });

  it("builds stable dedupe keys", () => {
    assert.equal(
      buildDedupeKey("scan_failed", ["job-1"]),
      "scan_failed:job-1",
    );
  });

  it("delivers signed webhook to local mock with required headers", async () => {
    const { createServer } = await import("node:http");
    const secret = "test-notify-secret-value-32chars!!";
    const received: { headers: Record<string, string | string[] | undefined>; body: string } = {
      headers: {},
      body: "",
    };
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        received.body = Buffer.concat(chunks).toString("utf8");
        received.headers = {
          "x-leavs-notify-signature": req.headers["x-leavs-notify-signature"],
          "x-leavs-notify-timestamp": req.headers["x-leavs-notify-timestamp"],
          "x-leavs-notify-nonce": req.headers["x-leavs-notify-nonce"],
        };
        res.writeHead(200);
        res.end("ok");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === "object");
    const { body, headers, payload } = signNotificationPayload(
      {
        event: "test_ping",
        tenantId: "00000000-0000-4000-8000-000000000099",
        occurredAt: new Date().toISOString(),
        dedupeKey: "test_ping:local",
        resource: { status: "test" },
      },
      secret,
    );
    const res = await fetch(`http://127.0.0.1:${addr.port}/hook`, {
      method: "POST",
      headers,
      body,
    });
    assert.equal(res.status, 200);
    assert.ok(received.headers["x-leavs-notify-signature"]);
    assert.ok(received.headers["x-leavs-notify-timestamp"]);
    assert.ok(received.headers["x-leavs-notify-nonce"]);
    const ok = verifyNotificationSignature({
      body: received.body,
      timestamp: String(received.headers["x-leavs-notify-timestamp"]),
      nonce: String(received.headers["x-leavs-notify-nonce"]),
      tenantId: payload.tenantId,
      signature: String(received.headers["x-leavs-notify-signature"]),
      secret,
    });
    assert.equal(ok, true);
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  });
});
