import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";

export default async function FindingsPage() {
  const session = await requireSession();
  const findings = await prisma.finding.findMany({
    where: { tenantId: session.tenantId },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { site: { select: { name: true } } },
  });

  return (
    <div>
      <PageHeader
        title="Findings"
        description="Evidence-backed signals. Score and AI text are not proof."
      />
      <div className="grid gap-2">
        {findings.length === 0 && (
          <Card className="py-12 text-center">
            <p className="font-medium text-foreground/90">Nothing on the radar</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Findings appear after a paired agent completes a scan job.
            </p>
          </Card>
        )}
        {findings.map((f) => (
          <Link key={f.id} href={`/dashboard/findings/${f.id}`}>
            <Card interactive>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{f.site.name}</p>
                  <code className="text-xs text-muted-foreground">{f.relativePath}</code>
                </div>
                <div className="flex gap-2">
                  <Badge
                    tone={
                      f.verdict === "confirmed_malicious" || f.verdict === "high_risk"
                        ? "danger"
                        : f.verdict === "suspicious"
                          ? "warn"
                          : "muted"
                    }
                  >
                    {f.verdict}
                  </Badge>
                  <Badge tone="muted">{f.reviewState}</Badge>
                  {f.score != null && <Badge>{Math.round(f.score)}</Badge>}
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
