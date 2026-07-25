import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { deterministicTriage } from "./mistral-triage.js";

describe("deterministicTriage", () => {
  it("always requires human review", () => {
    const t = deterministicTriage({
      relativePath: "wp-content/uploads/x.php",
      verdict: "high_risk",
      score: 80,
      evidence: [{ ruleId: "php.direct-eval", status: "verified" }],
      providerLabels: [],
    });
    assert.equal(t.needs_human_review, true);
    assert.ok(t.summary.includes("wp-content/uploads/x.php"));
  });
});
