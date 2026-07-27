import { notFound } from "next/navigation";
import { canMutate, requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { FindingActions } from "./finding-actions";
import { QuarantineHistory } from "./quarantine-history";

type Props = { params: Promise<{ findingId: string }> };

export default async function FindingDetailPage({ params }: Props) {
  const session = await requireSession();
  const { findingId } = await params;
  const finding = await prisma.finding.findFirst({
    where: { id: findingId, tenantId: session.tenantId },
    include: {
      providerVerdicts: true,
      site: true,
      quarantineRecords: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  });
  if (!finding) notFound();

  const evidence = Array.isArray(finding.evidence) ? finding.evidence : [];
  const ai = finding.aiTriage as {
    summary?: string;
    category?: string;
    confidence?: number;
    recommended_actions?: string[];
    uncertainties?: string[];
    needs_human_review?: boolean;
  } | null;
  const mutate = canMutate(session.role);

  return (
    <div>
      <PageHeader
        title="Finding detail"
        description={`${finding.site.name} · ${finding.relativePath}`}
        actions={
          <FindingActions
            findingId={finding.id}
            relativePath={finding.relativePath}
            operationalMode={finding.site.operationalMode}
            hasHash={!!finding.sha256}
            canMutate={mutate}
          />
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        <Badge tone="danger">{finding.verdict}</Badge>
        <Badge>{finding.reviewState}</Badge>
        {finding.score != null && <Badge tone="muted">score {finding.score}</Badge>}
        {finding.sha256 && (
          <Badge tone="muted">sha256 {finding.sha256.slice(0, 12)}…</Badge>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-medium">Evidence</h2>
          <ul className="space-y-2 text-sm">
            {evidence.map((e, i) => {
              const item = e as {
                kind?: string;
                ruleId?: string;
                ruleVersion?: string;
                status?: string;
                message?: string;
                snippet?: string;
              };
              return (
                <li key={i} className="rounded border border-border p-2">
                  <p className="text-xs text-muted-foreground">
                    {item.ruleId || item.kind} · {item.status} · v{item.ruleVersion || "?"}
                  </p>
                  {item.message && <p>{item.message}</p>}
                  {item.snippet && (
                    <pre className="mt-1 overflow-x-auto text-xs text-amber-200/90">
                      {item.snippet}
                    </pre>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        <Card>
          <h2 className="mb-2 font-medium">External context</h2>
          {finding.providerVerdicts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No provider verdicts yet (or providers disabled / unavailable).
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {finding.providerVerdicts.map((p) => (
                <li key={p.id} className="flex justify-between gap-2 border-b border-border pb-2">
                  <span>
                    {p.provider} · {p.verdict}
                  </span>
                  <Badge tone="muted">
                    {p.licenseMode} / {p.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-2 font-medium">AI triage (assisted)</h2>
          {!ai ? (
            <p className="text-sm text-muted-foreground">
              Pending enrichment or deterministic fallback not yet available.
            </p>
          ) : (
            <div className="space-y-2 text-sm">
              <p>{ai.summary}</p>
              <p className="text-muted-foreground">
                category: {ai.category} · confidence: {ai.confidence} · needs human review:{" "}
                {String(ai.needs_human_review ?? true)}
              </p>
              {ai.recommended_actions && ai.recommended_actions.length > 0 && (
                <ul className="list-disc pl-5">
                  {ai.recommended_actions.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              )}
              {ai.uncertainties && ai.uncertainties.length > 0 && (
                <p className="text-xs text-amber-300">
                  Uncertainties: {ai.uncertainties.join("; ")}
                </p>
              )}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-2 font-medium">Quarantine history</h2>
          <QuarantineHistory
            siteId={finding.siteId}
            canMutate={mutate}
            records={finding.quarantineRecords.map((q) => ({
              id: q.id,
              status: q.status,
              conflictNote: q.conflictNote,
              expectedSha256: q.expectedSha256,
              actualSha256: q.actualSha256,
              createdAt: q.createdAt.toISOString(),
            }))}
          />
        </Card>
      </div>
    </div>
  );
}
