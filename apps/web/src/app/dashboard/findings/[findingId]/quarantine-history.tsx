"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button } from "@/components/ui";

export function QuarantineHistory({
  siteId,
  canMutate,
  records,
}: {
  siteId: string;
  canMutate: boolean;
  records: Array<{
    id: string;
    status: string;
    conflictNote: string | null;
    expectedSha256: string;
    actualSha256: string | null;
    createdAt: string;
  }>;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);

  async function rescan() {
    setMsg(null);
    const res = await fetch(`/api/v1/sites/${siteId}/scan-jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profile: "quick" }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setMsg(err.error || "Rescan failed");
      return;
    }
    setMsg("Rescan queued — hash drift is not overwritten; re-approve only after a new finding.");
    router.refresh();
  }

  if (records.length === 0) {
    return <p className="text-sm text-muted-foreground">None</p>;
  }

  return (
    <ul className="space-y-3 text-sm">
      {records.map((q) => (
        <li key={q.id} className="rounded-xl border border-white/[0.06] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone={q.status === "conflict" ? "danger" : q.status === "applied" ? "ok" : "muted"}>
              {q.status}
            </Badge>
            <span className="text-xs text-muted-foreground">{q.createdAt}</span>
          </div>
          {q.status === "conflict" && (
            <div className="mt-2 space-y-2 text-xs">
              <p className="text-amber-200">
                Hash drift — file changed after approval. No silent overwrite.
              </p>
              {q.conflictNote && <p className="text-muted-foreground">{q.conflictNote}</p>}
              <p className="font-mono text-muted-foreground">
                expected {q.expectedSha256.slice(0, 16)}…
                {q.actualSha256 ? ` · actual ${q.actualSha256.slice(0, 16)}…` : ""}
              </p>
              {canMutate && (
                <Button type="button" variant="secondary" onClick={rescan}>
                  Rescan
                </Button>
              )}
            </div>
          )}
        </li>
      ))}
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
    </ul>
  );
}
