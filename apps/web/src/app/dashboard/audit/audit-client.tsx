"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Button, Card } from "@/components/ui";

type LogRow = {
  id: string;
  createdAt: string;
  actorType: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
};

export function AuditClient({
  initialLogs,
  canExport,
}: {
  initialLogs: LogRow[];
  canExport: boolean;
}) {
  const [action, setAction] = useState("");
  const [actorType, setActorType] = useState("");
  const [logs, setLogs] = useState(initialLogs);
  const [loading, setLoading] = useState(false);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (action) p.set("action", action);
    if (actorType) p.set("actorType", actorType);
    return p.toString();
  }, [action, actorType]);

  async function applyFilters() {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/audit?${query}`);
      if (!res.ok) return;
      const data = (await res.json()) as { logs: LogRow[] };
      setLogs(data.logs);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="label-caps">Action contains</span>
          <input
            className="rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="quarantine"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="label-caps">Actor type</span>
          <select
            className="rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2"
            value={actorType}
            onChange={(e) => setActorType(e.target.value)}
          >
            <option value="">any</option>
            <option value="user">user</option>
            <option value="agent">agent</option>
            <option value="worker">worker</option>
            <option value="system">system</option>
          </select>
        </label>
        <Button type="button" variant="secondary" onClick={applyFilters} disabled={loading}>
          Filter
        </Button>
        {canExport && (
          <Link
            href={`/api/v1/audit/export?${query}`}
            className="rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-2 text-sm font-semibold"
          >
            Export CSV
          </Link>
        )}
      </div>

      <div className="grid gap-2">
        {logs.map((l) => (
          <Card key={l.id} className="text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span>
                <span className="text-muted-foreground">{l.createdAt}</span> · {l.actorType}
                {l.actorId ? `:${l.actorId.slice(0, 8)}` : ""} ·{" "}
                <span className="font-medium">{l.action}</span>
              </span>
              <span className="text-xs text-muted-foreground">
                {l.targetType}
                {l.targetId ? ` ${l.targetId.slice(0, 8)}` : ""}
              </span>
            </div>
          </Card>
        ))}
        {logs.length === 0 && (
          <p className="text-sm text-muted-foreground">No audit rows for this filter.</p>
        )}
      </div>
    </div>
  );
}
