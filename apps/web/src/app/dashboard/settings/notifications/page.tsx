import { redirect } from "next/navigation";
import { ADMIN_ROLES, AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { NotificationsSettings } from "./notifications-settings";

export default async function NotificationsSettingsPage() {
  try {
    const session = await requireRole(ADMIN_ROLES);
    const endpoints = await prisma.notificationEndpoint.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: "desc" },
    });
    return (
      <div>
        <PageHeader
          title="Notification webhooks"
          description="Signed HTTPS webhooks only. Payloads never include snippets, secrets, or operator emails."
        />
        <NotificationsSettings
          initial={endpoints.map((e) => ({
            id: e.id,
            kind: e.kind,
            url: e.url,
            emailTo: e.emailTo,
            events: e.events,
            enabled: e.enabled,
          }))}
        />
      </div>
    );
  } catch (err) {
    if (err instanceof AuthError) redirect("/dashboard");
    throw err;
  }
}
