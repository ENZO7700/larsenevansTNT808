"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";

export function SiteActions({
  siteId,
  paired,
  canAdmin,
  canMutate,
}: {
  siteId: string;
  paired: boolean;
  canAdmin: boolean;
  canMutate: boolean;
}) {
  const router = useRouter();
  const [pairCode, setPairCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (!canAdmin && !canMutate) {
    return <p className="text-xs text-muted-foreground">View-only — pairing and scans disabled.</p>;
  }

  async function issuePairing() {
    setMsg(null);
    const res = await fetch(`/api/v1/sites/${siteId}/pair`, { method: "POST" });
    if (!res.ok) {
      setMsg("Failed to issue pairing code");
      return;
    }
    const data = (await res.json()) as { code: string; expiresAt: string };
    setPairCode(data.code);
    setExpiresAt(data.expiresAt);
  }

  async function startScan() {
    setMsg(null);
    const res = await fetch(`/api/v1/sites/${siteId}/scan-jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profile: "standard" }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setMsg(err.error || "Failed to start scan");
      return;
    }
    setMsg("Scan job queued — agent will pick it up on next poll.");
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        {canAdmin && (
          <Button type="button" variant="secondary" onClick={issuePairing}>
            Issue pairing code
          </Button>
        )}
        {canMutate && (
          <Button type="button" onClick={startScan} disabled={!paired}>
            Start standard scan
          </Button>
        )}
      </div>
      {pairCode && (
        <div className="rounded-md border border-border bg-card px-3 py-2 text-sm">
          <p>
            Code: <code className="font-mono text-primary">{pairCode}</code>
          </p>
          <p className="text-xs text-muted-foreground">
            Expires: {expiresAt} · run <code>wp leavs pair --code={pairCode}</code>
          </p>
        </div>
      )}
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
    </div>
  );
}
