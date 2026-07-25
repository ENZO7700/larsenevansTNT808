import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let db: "ok" | "error" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = "error";
  }

  const status = db === "ok" ? 200 : 503;
  return NextResponse.json(
    {
      status: db === "ok" ? "ok" : "degraded",
      service: "leavs-web",
      db,
      time: new Date().toISOString(),
    },
    { status },
  );
}
