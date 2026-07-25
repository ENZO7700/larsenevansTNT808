import type { ProviderVerdict } from "@leavs/contracts";
import type { ProviderLookup, ThreatIntelProvider } from "./types.js";
import { CircuitBreaker, withTimeout } from "../circuit-breaker.js";
import type { WorkerEnv } from "../env.js";

const breaker = new CircuitBreaker();

/**
 * abuse.ch adapters (MalwareBazaar / URLhaus / ThreatFox).
 * Hash-first. Never uploads full files.
 * 429/5xx/timeout → unavailable, never lowers risk to clean.
 */
export class AbuseChProvider implements ThreatIntelProvider {
  name = "abuse.ch";

  constructor(private env: WorkerEnv) {}

  async lookup(input: ProviderLookup): Promise<ProviderVerdict[]> {
    const mode = this.env.THREAT_INTEL_MODE;
    if (mode === "disabled" || !this.env.ABUSECH_AUTH_KEY) {
      return [
        {
          provider: this.name,
          observable: input.sha256 || "n/a",
          hash: input.sha256,
          verdict: "not_checked",
          labels: [],
          licenseMode: "disabled",
          status: "not_checked",
        },
      ];
    }

    if (breaker.isOpen) {
      return [
        {
          provider: this.name,
          observable: input.sha256 || "n/a",
          hash: input.sha256,
          verdict: "unavailable",
          labels: ["circuit_open"],
          licenseMode: mode,
          status: "unavailable",
        },
      ];
    }

    if (!input.sha256) {
      return [
        {
          provider: this.name,
          observable: "n/a",
          verdict: "not_checked",
          labels: [],
          licenseMode: mode,
          status: "not_checked",
        },
      ];
    }

    try {
      const form = new URLSearchParams();
      form.set("query", "get_info");
      form.set("hash", input.sha256);

      const res = await withTimeout(
        fetch("https://mb-api.abuse.ch/api/v1/", {
          method: "POST",
          headers: {
            "Auth-Key": this.env.ABUSECH_AUTH_KEY,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }),
        8_000,
      );

      if (res.status === 429 || res.status >= 500) {
        breaker.recordFailure();
        return [
          {
            provider: this.name,
            observable: input.sha256,
            hash: input.sha256,
            verdict: "unavailable",
            labels: [`http_${res.status}`],
            licenseMode: mode,
            status: "unavailable",
          },
        ];
      }

      const data = (await res.json()) as {
        query_status?: string;
        data?: Array<{ signature?: string }>;
      };
      breaker.recordSuccess();

      if (data.query_status === "ok" && data.data && data.data.length > 0) {
        return [
          {
            provider: "malwarebazaar",
            observable: input.sha256,
            hash: input.sha256,
            verdict: "malicious",
            confidence: 0.9,
            labels: data.data.map((d) => d.signature || "known").filter(Boolean),
            licenseMode: mode,
            sourceReference: "https://bazaar.abuse.ch/",
            status: "verified",
            observedAt: new Date().toISOString(),
          },
        ];
      }

      // hash unknown — not proof of clean
      return [
        {
          provider: "malwarebazaar",
          observable: input.sha256,
          hash: input.sha256,
          verdict: "unknown",
          labels: ["not_found"],
          licenseMode: mode,
          status: "verified",
          observedAt: new Date().toISOString(),
        },
      ];
    } catch {
      breaker.recordFailure();
      return [
        {
          provider: this.name,
          observable: input.sha256,
          hash: input.sha256,
          verdict: "unavailable",
          labels: ["timeout_or_error"],
          licenseMode: mode,
          status: "unavailable",
        },
      ];
    }
  }
}
