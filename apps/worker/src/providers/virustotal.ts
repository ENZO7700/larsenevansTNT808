import type { ProviderVerdict } from "@leavs/contracts";
import type { ProviderLookup, ThreatIntelProvider } from "./types.js";
import type { WorkerEnv } from "../env.js";

/**
 * VirusTotal premium-ready adapter.
 * Public free tier is non-commercial — fail closed unless commercial mode + key.
 * Hash-only lookup; never uploads samples.
 */
export class VirusTotalProvider implements ThreatIntelProvider {
  name = "virustotal";

  constructor(private env: WorkerEnv) {}

  async lookup(input: ProviderLookup): Promise<ProviderVerdict[]> {
    const mode = this.env.THREAT_INTEL_MODE;

    if (mode !== "commercial" || !this.env.VIRUSTOTAL_API_KEY) {
      return [
        {
          provider: this.name,
          observable: input.sha256 || "n/a",
          hash: input.sha256,
          verdict: "not_checked",
          labels: mode === "community" ? ["public_vt_non_commercial"] : ["disabled"],
          licenseMode: mode === "commercial" ? "commercial" : mode,
          status: "not_checked",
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
          licenseMode: "commercial",
          status: "not_checked",
        },
      ];
    }

    try {
      const res = await fetch(
        `https://www.virustotal.com/api/v3/files/${input.sha256}`,
        {
          headers: { "x-apikey": this.env.VIRUSTOTAL_API_KEY },
          signal: AbortSignal.timeout(8_000),
        },
      );

      if (res.status === 404) {
        return [
          {
            provider: this.name,
            observable: input.sha256,
            hash: input.sha256,
            verdict: "unknown",
            labels: ["not_found"],
            licenseMode: "commercial",
            status: "verified",
          },
        ];
      }

      if (!res.ok) {
        return [
          {
            provider: this.name,
            observable: input.sha256,
            hash: input.sha256,
            verdict: "unavailable",
            labels: [`http_${res.status}`],
            licenseMode: "commercial",
            status: "unavailable",
          },
        ];
      }

      const json = (await res.json()) as {
        data?: {
          attributes?: {
            last_analysis_stats?: { malicious?: number; suspicious?: number };
          };
        };
      };
      const stats = json.data?.attributes?.last_analysis_stats;
      const malicious = stats?.malicious ?? 0;
      const suspicious = stats?.suspicious ?? 0;

      let verdict: ProviderVerdict["verdict"] = "unknown";
      if (malicious > 0) verdict = "malicious";
      else if (suspicious > 0) verdict = "suspicious";

      return [
        {
          provider: this.name,
          observable: input.sha256,
          hash: input.sha256,
          verdict,
          confidence: malicious > 5 ? 0.95 : malicious > 0 ? 0.7 : 0.4,
          labels: [`malicious:${malicious}`, `suspicious:${suspicious}`],
          licenseMode: "commercial",
          sourceReference: "https://www.virustotal.com/",
          status: "verified",
          observedAt: new Date().toISOString(),
        },
      ];
    } catch {
      return [
        {
          provider: this.name,
          observable: input.sha256,
          hash: input.sha256,
          verdict: "unavailable",
          labels: ["timeout_or_error"],
          licenseMode: "commercial",
          status: "unavailable",
        },
      ];
    }
  }
}
