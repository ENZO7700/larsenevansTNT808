import { notFound } from "next/navigation";
import { canAdmin, canMutate, requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { SiteActions } from "./site-actions";

type Props = { params: Promise<{ siteId: string }> };

export default async function SiteDetailPage({ params }: Props) {
  const session = await requireSession();
  const { siteId } = await params;
  const site = await prisma.site.findFirst({
    where: { id: siteId, tenantId: session.tenantId },
  });
  if (!site) notFound();

  const jobs = await prisma.scanJob.findMany({
    where: { siteId: site.id, tenantId: session.tenantId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  const findings = await prisma.finding.findMany({
    where: { siteId: site.id, tenantId: session.tenantId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return (
    <div>
      <PageHeader
        title={site.name}
        description={site.siteUrl || site.id}
        actions={
          <SiteActions
            siteId={site.id}
            paired={!!site.siteSecretEnc}
            canAdmin={canAdmin(session.role)}
            canMutate={canMutate(session.role)}
          />
        }
      />

      <div className="mb-6 grid gap-3 md:grid-cols-3">
        <Card>
          <p className="text-xs text-muted-foreground">Agent</p>
          <p className="font-medium">{site.agentVersion || "—"}</p>
        </Card>
        <Card>
          <p className="text-xs text-muted-foreground">Last heartbeat</p>
          <p className="font-medium">
            {site.lastHeartbeatAt?.toISOString() || "never"}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-muted-foreground">Mode</p>
          <Badge>{site.operationalMode}</Badge>
        </Card>
      </div>

      <h2 className="mb-2 text-lg font-medium">Recent scan jobs</h2>
      <div className="mb-8 grid gap-2">
        {jobs.length === 0 && (
          <p className="text-sm text-muted-foreground">No jobs yet.</p>
        )}
        {jobs.map((j) => (
          <Card key={j.id} className="flex justify-between text-sm">
            <span>
              {j.profile} · {j.id.slice(0, 8)}
            </span>
            <Badge
              tone={
                j.status === "completed"
                  ? "ok"
                  : j.status === "failed"
                    ? "danger"
                    : "default"
              }
            >
              {j.status}
            </Badge>
          </Card>
        ))}
      </div>

      <h2 className="mb-2 text-lg font-medium">Recent findings</h2>
      <div className="grid gap-2">
        {findings.length === 0 && (
          <p className="text-sm text-muted-foreground">No findings yet.</p>
        )}
        {findings.map((f) => (
          <Card key={f.id} className="text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <code className="text-xs">{f.relativePath}</code>
              <div className="flex gap-2">
                <Badge tone={f.verdict === "high_risk" || f.verdict === "confirmed_malicious" ? "danger" : "warn"}>
                  {f.verdict}
                </Badge>
                <Badge tone="muted">{f.reviewState}</Badge>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
