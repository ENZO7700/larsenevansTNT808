import { canAdmin, requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { AuditClient } from "./audit-client";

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
        description="Append-only trail. Secrets and full snippets are redacted. CSV export is owner/admin only."
      />
      <AuditClient
        canExport={canAdmin(session.role)}
        initialLogs={logs.map((l) => ({
          id: l.id,
          createdAt: l.createdAt.toISOString(),
          actorType: l.actorType,
          actorId: l.actorId,
          action: l.action,
          targetType: l.targetType,
          targetId: l.targetId,
        }))}
      />
    </div>
  );
}
