import Link from "next/link";
import { ADMIN_ROLES, requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { CreateIcloudSourceForm } from "./create-icloud-source-form";

export default async function SourcesPage() {
  const session = await requireSession();
  const isAdmin = ADMIN_ROLES.includes(session.role);
  const [sites, sources] = await Promise.all([
    prisma.site.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { name: "asc" },
    }),
    prisma.source.findMany({
      where: { tenantId: session.tenantId },
      include: { icloudProfile: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div>
      <PageHeader
        title="Sources"
        description="WordPress sites and cloud endpoints in one fleet view. iCloud stubs prepare pairing for the macOS agent (S1)."
      />

      <section className="mb-10">
        <h2 className="mb-3 text-sm font-medium tracking-wide text-muted-foreground">
          WordPress
        </h2>
        <div className="grid gap-3">
          {sites.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No sites yet.{" "}
              <Link href="/dashboard/sites" className="text-[#00e5a0] hover:underline">
                Create one
              </Link>
              .
            </p>
          )}
          {sites.map((s) => (
            <Card key={s.id} interactive className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link href={`/dashboard/sites/${s.id}`} className="font-medium hover:text-[#00e5a0]">
                  {s.name}
                </Link>
                <p className="text-xs text-muted-foreground">{s.siteUrl || "—"}</p>
              </div>
              <div className="flex gap-2">
                <Badge>wordpress</Badge>
                <Badge tone={s.siteSecretEnc ? "ok" : "warn"}>
                  {s.siteSecretEnc ? "paired" : "unpaired"}
                </Badge>
                <Badge>{s.operationalMode}</Badge>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium tracking-wide text-muted-foreground">
          iCloud Drive
        </h2>
        <div className="mb-6">
          <CreateIcloudSourceForm canAdmin={isAdmin} />
        </div>
        <div className="grid gap-3">
          {sources.length === 0 && (
            <p className="text-sm text-muted-foreground">No iCloud sources registered yet.</p>
          )}
          {sources.map((s) => (
            <Card key={s.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">
                  {s.icloudProfile?.deviceId ?? "—"} ·{" "}
                  {(s.icloudProfile?.roots ?? []).slice(0, 2).join(", ") || "no roots"}
                  {(s.icloudProfile?.roots.length ?? 0) > 2 ? "…" : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Badge>icloud_drive</Badge>
                <Badge>{s.icloudProfile?.platform ?? s.agentType}</Badge>
                <Badge tone={s.sourceSecretEnc ? "ok" : "warn"}>
                  {s.sourceSecretEnc ? "paired" : "stub"}
                </Badge>
                <Badge>{s.operationalMode}</Badge>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
