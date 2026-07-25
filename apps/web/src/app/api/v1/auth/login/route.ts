import { NextRequest } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  ensureSeedAdmin,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { handleRouteError, jsonOk, jsonError, requestIdFromHeaders } from "@/lib/http";

const Body = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    await ensureSeedAdmin();
    const body = Body.parse(await req.json());
    const email = body.email.toLowerCase().trim();
    const password = body.password;
    const user = await prisma.user.findFirst({
      where: { email },
    });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return jsonError(401, "invalid_credentials");
    }

    const token = await createSessionToken({
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
    });
    await setSessionCookie(token);
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await writeAudit({
      tenantId: user.tenantId,
      actorType: "user",
      actorId: user.id,
      action: "auth.login",
      targetType: "user",
      targetId: user.id,
      requestId: requestIdFromHeaders(req.headers),
    });
    return jsonOk({ ok: true, role: user.role });
  } catch (err) {
    return handleRouteError(err);
  }
}
