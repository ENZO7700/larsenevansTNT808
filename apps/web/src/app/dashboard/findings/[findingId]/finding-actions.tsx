"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";

export function FindingActions({
  findingId,
  operationalMode,
  hasHash,
}: {
  findingId: string;
  operationalMode: string;
  hasHash: boolean;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function setReview(state: string) {
    setMsg(null);
    const res = await fetch(`/api/v1/findings/${findingId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ state, reason: reason || undefined }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setMsg(err.error || "Update failed");
      return;
    }
    router.refresh();
  }

  async function quarantine() {
    setMsg(null);
    if (!reason) {
      setMsg("Reason required");
      return;
    }
    const res = await fetch(`/api/v1/findings/${findingId}/quarantine`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        reason,
        confirmCoreOrPlugin: true,
        maintenanceWindowAck: true,
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setMsg(err.error || "Quarantine failed");
      return;
    }
    setMsg("Quarantine approved — agent will apply on next poll.");
    router.refresh();
  }

  return (
    <div className="flex max-w-md flex-col gap-2">
      <input
        className="rounded-md border border-input bg-card px-3 py-1.5 text-sm"
        placeholder="Reason (required for benign / quarantine)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => setReview("investigating")}>
          Investigating
        </Button>
        <Button type="button" variant="secondary" onClick={() => setReview("benign")}>
          Mark benign
        </Button>
        <Button type="button" variant="secondary" onClick={() => setReview("resolved")}>
          Resolve
        </Button>
        <Button
          type="button"
          variant="danger"
          onClick={quarantine}
          disabled={operationalMode === "report_only" || !hasHash}
        >
          Approve quarantine
        </Button>
      </div>
      {operationalMode === "report_only" && (
        <p className="text-xs text-amber-300">Site is report-only — quarantine disabled.</p>
      )}
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
    </div>
  );
}
