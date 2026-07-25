import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";

export default async function JobsPage() {
  const session = await requireSession();
  const jobs = await prisma.scanJob.findMany({
    where: { tenantId: session.tenantId },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      site: { select: { name: true } },
      events: { orderBy: { occurredAt: "asc" }, take: 8 },
    },
  });

  return (
    <div>
      <PageHeader
        title="Scan jobs"
        description="Timeline: create → assign → manifest → batch → enrichment → triage → finish"
      />
      <div className="grid gap-3">
        {jobs.map((j) => (
          <Card key={j.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">
                  {j.site.name} · {j.profile}
                </p>
                <p className="text-xs text-muted-foreground">{j.id}</p>
              </div>
              <div className="flex gap-2">
                <Badge>{j.status}</Badge>
                <Badge tone="muted">{j.findingCount} findings</Badge>
              </div>
            </div>
            {j.events.length > 0 && (
              <ol className="mt-3 space-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
                {j.events.map((e) => (
                  <li key={e.id}>
                    {e.occurredAt.toISOString()} — {e.eventType}
                    {e.message ? `: ${e.message}` : ""}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
