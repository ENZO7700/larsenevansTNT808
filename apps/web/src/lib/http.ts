import { NextResponse } from "next/server";
import { AuthError } from "./auth";
import { ZodError } from "zod";

export function jsonOk<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, { status: 200, ...init });
}

export function jsonCreated<T>(data: T): NextResponse {
  return NextResponse.json(data, { status: 201 });
}

export function jsonError(
  status: number,
  code: string,
  message?: string,
): NextResponse {
  // Generic agent auth errors intentionally vague
  return NextResponse.json(
    { error: code, message: message ?? code },
    { status },
  );
}

export function handleRouteError(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return jsonError(err.code === "unauthorized" ? 401 : 403, err.code);
  }
  if (err instanceof ZodError) {
    return jsonError(400, "validation_error", err.issues.map((i) => i.message).join("; "));
  }
  console.error("route_error", err instanceof Error ? err.message : "unknown");
  return jsonError(500, "internal_error");
}

export function requestIdFromHeaders(headers: Headers): string {
  return headers.get("x-request-id") || crypto.randomUUID();
}
