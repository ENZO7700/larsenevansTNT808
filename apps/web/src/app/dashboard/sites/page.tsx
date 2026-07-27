import Link from "next/link";
import { canAdmin, requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { CreateSiteForm } from "./create-site-form";

export default async function SitesPage() {
  const session = await requireSession();
  const sites = await prisma.site.findMany({
    where: { tenantId: session.tenantId },
    orderBy: { name: "asc" },
  });

  return (
    <div>
      <PageHeader
        title="Sites"
        description="Pair WordPress agents with a one-time code. Secrets never appear in logs."
      />
      <div className="mb-8">
        <CreateSiteForm canAdmin={canAdmin(session.role)} />
      </div>
      <div className="grid gap-3">
        {sites.map((s) => (
          <Card key={s.id} interactive className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Link href={`/dashboard/sites/${s.id}`} className="font-medium hover:text-[#00e5a0]">
                {s.name}
              </Link>
              <p className="text-xs text-muted-foreground">{s.siteUrl || "—"}</p>
            </div>
            <div className="flex gap-2">
              <Badge tone={s.siteSecretEnc ? "ok" : "warn"}>
                {s.siteSecretEnc ? "paired" : "unpaired"}
              </Badge>
              <Badge>{s.operationalMode}</Badge>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
