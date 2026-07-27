"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card } from "@/components/ui";

const EVENT_OPTIONS = [
  "agent_offline",
  "finding_high_risk",
  "quarantine_applied",
  "quarantine_conflict",
  "scan_failed",
] as const;

type Endpoint = {
  id: string;
  kind: string;
  url: string | null;
  emailTo: string | null;
  events: string[];
  enabled: boolean;
};

export function NotificationsSettings({ initial }: { initial: Endpoint[] }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(["finding_high_risk", "quarantine_conflict"]);
  const [secretOnce, setSecretOnce] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  function toggleEvent(ev: string) {
    setEvents((prev) => (prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev]));
  }

  async function createWebhook(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setSecretOnce(null);
    const res = await fetch("/api/v1/notifications/endpoints", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "webhook", url, events }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setMsg(err.error || "Create failed");
      return;
    }
    const data = (await res.json()) as { secret: string };
    setSecretOnce(data.secret);
    setUrl("");
    router.refresh();
  }

  async function ping(id: string) {
    setMsg(null);
    const res = await fetch(`/api/v1/notifications/endpoints/${id}/ping`, { method: "POST" });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setMsg(err.error || "Ping failed");
      return;
    }
    setMsg("Test ping sent (signed).");
  }

  async function remove(id: string) {
    setMsg(null);
    const res = await fetch(`/api/v1/notifications/endpoints/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setMsg("Delete failed");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="mb-3 font-medium">Add HTTPS webhook</h2>
        <form onSubmit={createWebhook} className="flex flex-col gap-3">
          <input
            className="rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2 text-sm"
            placeholder="https://example.com/hooks/leavs"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <div className="flex flex-wrap gap-3 text-xs">
            {EVENT_OPTIONS.map((ev) => (
              <label key={ev} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={events.includes(ev)}
                  onChange={() => toggleEvent(ev)}
                />
                {ev}
              </label>
            ))}
          </div>
          <Button type="submit">Create endpoint</Button>
        </form>
        {secretOnce && (
          <p className="mt-3 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-100">
            Store this signing secret now (shown once):{" "}
            <code className="break-all font-mono">{secretOnce}</code>
          </p>
        )}
      </Card>

      <div className="grid gap-3">
        {initial.map((ep) => (
          <Card key={ep.id} className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <p className="font-medium">{ep.kind}</p>
              <p className="text-xs text-muted-foreground">{ep.url || ep.emailTo}</p>
              <p className="text-xs text-steel">{ep.events.join(", ")}</p>
            </div>
            <div className="flex gap-2">
              {ep.kind === "webhook" && (
                <Button type="button" variant="secondary" onClick={() => ping(ep.id)}>
                  Test ping
                </Button>
              )}
              <Button type="button" variant="danger" onClick={() => remove(ep.id)}>
                Delete
              </Button>
            </div>
          </Card>
        ))}
        {initial.length === 0 && (
          <p className="text-sm text-muted-foreground">No notification endpoints yet.</p>
        )}
      </div>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
    </div>
  );
}
