import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";

export default async function AuditPage() {
  const session = await requireSession();
  const logs = await prisma.auditLog.findMany({
    where: { tenantId: session.tenantId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Append-only trail. Secrets and full snippets are redacted."
      />
      <div className="grid gap-2">
        {logs.map((l) => (
          <Card key={l.id} className="text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span>
                <span className="text-muted-foreground">{l.createdAt.toISOString()}</span>{" "}
                · {l.actorType}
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
      </div>
    </div>
  );
}
