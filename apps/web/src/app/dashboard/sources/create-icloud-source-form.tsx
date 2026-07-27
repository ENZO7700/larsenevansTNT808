"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";

export function CreateIcloudSourceForm({ canAdmin }: { canAdmin: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [rootsText, setRootsText] = useState("~/Library/Mobile Documents/com~apple~CloudDocs");
  const [error, setError] = useState<string | null>(null);

  if (!canAdmin) {
    return (
      <p className="text-sm text-muted-foreground">
        Only owners and admins can register iCloud sources.
      </p>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const roots = rootsText
      .split(/[\n,]/)
      .map((r) => r.trim())
      .filter(Boolean);
    if (roots.length === 0) {
      setError("Add at least one root path");
      return;
    }
    const res = await fetch("/api/v1/sources", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "icloud_drive",
        name,
        deviceId,
        roots,
        platform: "macos",
        syncMode: "local_only",
        operationalMode: "report_only",
        agentType: "macos_native",
      }),
    });
    if (!res.ok) {
      setError("Failed to create iCloud source");
      return;
    }
    setName("");
    setDeviceId("");
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      className="surface-glass edge-specular flex flex-col gap-4 rounded-2xl p-5"
    >
      <p className="text-sm text-muted-foreground">
        Register an iCloud Drive endpoint stub for a future macOS agent. Roots are stored as
        strings — no live scan in S0.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="label-caps">Name</span>
          <input
            className="rounded-2xl border border-white/[0.08] bg-black/40 px-3 py-2 outline-none focus:border-[#00e5a0]/40 focus:ring-2 focus:ring-[#00e5a0]/20"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="MacBook Pro — iCloud"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="label-caps">Device label</span>
          <input
            className="min-w-[14rem] rounded-2xl border border-white/[0.08] bg-black/40 px-3 py-2 outline-none focus:border-[#00e5a0]/40 focus:ring-2 focus:ring-[#00e5a0]/20"
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            required
            placeholder="erik-mbp"
          />
        </label>
        <Button type="submit">Create iCloud source</Button>
      </div>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="label-caps">Roots (one per line)</span>
        <textarea
          className="min-h-[4.5rem] rounded-2xl border border-white/[0.08] bg-black/40 px-3 py-2 font-mono text-xs outline-none focus:border-[#00e5a0]/40 focus:ring-2 focus:ring-[#00e5a0]/20"
          value={rootsText}
          onChange={(e) => setRootsText(e.target.value)}
          required
        />
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
