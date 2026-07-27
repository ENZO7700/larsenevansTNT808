"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";

function isSensitivePath(path: string): boolean {
  return (
    path.startsWith("wp-admin/") ||
    path.startsWith("wp-includes/") ||
    path.startsWith("wp-content/plugins/") ||
    path.startsWith("wp-content/themes/")
  );
}

export function FindingActions({
  findingId,
  relativePath,
  operationalMode,
  hasHash,
  canMutate,
}: {
  findingId: string;
  relativePath: string;
  operationalMode: string;
  hasHash: boolean;
  canMutate: boolean;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [confirmCore, setConfirmCore] = useState(false);
  const [confirmMaint, setConfirmMaint] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const sensitive = isSensitivePath(relativePath);
  const reportOnly = operationalMode === "report_only";

  if (!canMutate) {
    return (
      <p className="text-xs text-muted-foreground">
        View-only role — review and quarantine actions are disabled.
      </p>
    );
  }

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
    if (!reason || reason.trim().length < 3) {
      setMsg("Reason required (min 3 characters)");
      return;
    }
    if (sensitive && (!confirmCore || !confirmMaint)) {
      setMsg("Core/plugin/theme paths require both confirmation checkboxes");
      return;
    }
    const res = await fetch(`/api/v1/findings/${findingId}/quarantine`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        reason,
        confirmCoreOrPlugin: sensitive ? confirmCore : undefined,
        maintenanceWindowAck: sensitive ? confirmMaint : undefined,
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
        className="min-h-11 w-full touch-manipulation rounded-xl border border-input bg-card px-3 py-2.5 text-base sm:text-sm"
        placeholder="Reason (required for benign / quarantine)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      {sensitive && !reportOnly && (
        <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-100/90 sm:text-xs">
          <p className="font-medium">Step-up confirmation (core / plugin / theme)</p>
          <label className="flex min-h-11 touch-manipulation items-start gap-3">
            <input
              type="checkbox"
              checked={confirmCore}
              onChange={(e) => setConfirmCore(e.target.checked)}
              className="mt-1 h-5 w-5 shrink-0"
            />
            <span>
              I confirm this path is under WordPress core, a plugin, or a theme and quarantine is
              intentional.
            </span>
          </label>
          <label className="flex min-h-11 touch-manipulation items-start gap-3">
            <input
              type="checkbox"
              checked={confirmMaint}
              onChange={(e) => setConfirmMaint(e.target.checked)}
              className="mt-1 h-5 w-5 shrink-0"
            />
            <span>
              I acknowledge maintenance impact and have coordinated a maintenance window if needed.
            </span>
          </label>
        </div>
      )}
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
          disabled={reportOnly || !hasHash}
        >
          Approve quarantine
        </Button>
      </div>
      {reportOnly && (
        <p className="text-xs text-amber-300">Site is report-only — quarantine disabled.</p>
      )}
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
    </div>
  );
}
