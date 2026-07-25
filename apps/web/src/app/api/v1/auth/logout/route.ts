import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, readSession } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { requestIdFromHeaders } from "@/lib/http";

export async function POST(req: NextRequest) {
  const session = await readSession();
  if (session) {
    await writeAudit({
      tenantId: session.tenantId,
      actorType: "user",
      actorId: session.userId,
      action: "auth.logout",
      targetType: "user",
      targetId: session.userId,
      requestId: requestIdFromHeaders(req.headers),
    });
  }
  await clearSessionCookie();
  const accept = req.headers.get("accept") || "";
  if (accept.includes("text/html")) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.json({ ok: true });
}
