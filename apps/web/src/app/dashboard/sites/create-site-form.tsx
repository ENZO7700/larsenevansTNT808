"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";

export function CreateSiteForm({ canAdmin }: { canAdmin: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [siteUrl, setSiteUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!canAdmin) {
    return (
      <p className="text-sm text-muted-foreground">Only owners and admins can create sites.</p>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/sites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, siteUrl: siteUrl || undefined }),
    });
    if (!res.ok) {
      setError("Failed to create site");
      return;
    }
    setName("");
    setSiteUrl("");
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      className="surface-glass edge-specular flex flex-wrap items-end gap-4 rounded-2xl p-5"
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="label-caps">Name</span>
        <input
          className="rounded-2xl border border-white/[0.08] bg-black/40 px-3 py-2 outline-none focus:border-[#00e5a0]/40 focus:ring-2 focus:ring-[#00e5a0]/20"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="label-caps">Site URL</span>
        <input
          className="rounded-2xl border border-white/[0.08] bg-black/40 px-3 py-2 outline-none focus:border-[#00e5a0]/40 focus:ring-2 focus:ring-[#00e5a0]/20"
          value={siteUrl}
          onChange={(e) => setSiteUrl(e.target.value)}
          placeholder="https://example.com"
        />
      </label>
      <Button type="submit">Create site</Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
