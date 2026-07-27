import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { pingRedis } from "@/lib/queue";

export const dynamic = "force-dynamic";

export async function GET() {
  let db: "ok" | "error" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = "error";
  }

  const redis = await pingRedis();
  const ok = db === "ok";
  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      service: "leavs-web",
      db,
      redis,
      notifications:
        redis === "ok" ? "queued" : redis === "skipped" ? "inline" : "inline_fallback",
      time: new Date().toISOString(),
    },
    { status: ok ? 200 : 503 },
  );
}
