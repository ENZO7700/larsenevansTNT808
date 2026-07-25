import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { agentStatus } from "@/lib/utils";
import { Badge, Card, PageHeader } from "@/components/ui";

export default async function DashboardPage() {
  const session = await requireSession();
  const sites = await prisma.site.findMany({
    where: { tenantId: session.tenantId },
    orderBy: { name: "asc" },
  });

  const openBySite = await prisma.finding.groupBy({
    by: ["siteId"],
    where: {
      tenantId: session.tenantId,
      reviewState: { in: ["new", "investigating", "remediation_pending"] },
    },
    _count: true,
  });
  const openMap = new Map(openBySite.map((r) => [r.siteId, r._count]));

  return (
    <div>
      <PageHeader
        title="Fleet"
        description="Heartbeat, last scan, open findings. No simplified “secure” badge."
        actions={
          <Link
            href="/dashboard/sites"
            className="rounded-2xl bg-[#00e5a0] px-4 py-2 text-sm font-semibold text-[#050507] shadow-[0_0_20px_-4px_rgba(0,229,160,0.45)] motion-spring hover:brightness-110"
          >
            Manage sites
          </Link>
        }
      />

      {sites.length === 0 ? (
        <Card className="animate-fade-up-delay py-12 text-center">
          <p className="text-base font-medium text-foreground/90">Your fleet is quiet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Create a site, issue a pairing code, and connect a WordPress agent to start
            report-only scanning.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3 animate-fade-up-delay">
          {sites.map((site) => {
            const status = agentStatus(site.lastHeartbeatAt, site.lastScanAt);
            const open = openMap.get(site.id) ?? 0;
            return (
              <Card
                key={site.id}
                interactive
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <Link
                    href={`/dashboard/sites/${site.id}`}
                    className="font-medium text-foreground hover:text-[#00e5a0] motion-spring"
                  >
                    {site.name}
                  </Link>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {site.siteUrl || "URL unknown"} · agent {site.agentVersion || "—"} · WP{" "}
                    {site.wordpressVersion || "—"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge
                    tone={
                      status === "online"
                        ? "ok"
                        : status === "offline" || status === "scan_overdue"
                          ? "warn"
                          : "muted"
                    }
                  >
                    {status}
                  </Badge>
                  <Badge tone={open > 0 ? "danger" : "muted"}>{open} open</Badge>
                  <Badge tone="default">{site.operationalMode}</Badge>
                  <span className="text-steel">
                    last scan:{" "}
                    {site.lastScanAt ? site.lastScanAt.toISOString() : "never"}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
