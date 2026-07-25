import type { ProviderVerdict } from "@leavs/contracts";

export type ProviderLookup = {
  tenantId: string;
  sha256?: string;
  urls?: string[];
  domains?: string[];
};

export interface ThreatIntelProvider {
  name: string;
  lookup(input: ProviderLookup): Promise<ProviderVerdict[]>;
}
