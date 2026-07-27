import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { prisma } from "./db";
import { getEnv } from "./env";

export type SessionUser = {
  userId: string;
  tenantId: string;
  email: string;
  role: Role;
};

const COOKIE = "leavs_session";

function secretKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().SESSION_SECRET);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    userId: user.userId,
    tenantId: user.tenantId,
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secretKey());
}

export async function readSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.tenantId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      tenantId: payload.tenantId,
      email: payload.email,
      role: payload.role as Role,
    };
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<SessionUser> {
  const s = await readSession();
  if (!s) {
    throw new AuthError("unauthorized");
  }
  return s;
}

export async function requireRole(roles: Role[]): Promise<SessionUser> {
  const s = await requireSession();
  if (!roles.includes(s.role)) {
    throw new AuthError("forbidden");
  }
  return s;
}

export class AuthError extends Error {
  constructor(public code: "unauthorized" | "forbidden") {
    super(code);
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

/** Mutations requiring elevated roles */
export const MUTATION_ROLES: Role[] = ["owner", "admin", "analyst"];
export const ADMIN_ROLES: Role[] = ["owner", "admin"];
export const VIEW_ROLES: Role[] = ["owner", "admin", "analyst", "viewer", "readonly"];

export function canMutate(role: Role): boolean {
  return (MUTATION_ROLES as string[]).includes(role);
}

export function canAdmin(role: Role): boolean {
  return (ADMIN_ROLES as string[]).includes(role);
}

/**
 * Ensures the configured seed operator exists.
 * Email is always stored lowercased. In development, if the seed user already
 * exists but SEED_ADMIN_PASSWORD no longer matches, the hash is re-synced so
 * .env remains the source of truth for local login.
 */
export async function ensureSeedAdmin(): Promise<void> {
  const env = getEnv();
  if (!env.SEED_ADMIN_EMAIL || !env.SEED_ADMIN_PASSWORD) return;

  const email = env.SEED_ADMIN_EMAIL.toLowerCase().trim();
  const password = env.SEED_ADMIN_PASSWORD;
  const existing = await prisma.user.findFirst({
    where: { email },
  });

  if (existing) {
    if (env.NODE_ENV === "development") {
      const matches = await verifyPassword(password, existing.passwordHash);
      if (!matches) {
        await prisma.user.update({
          where: { id: existing.id },
          data: { passwordHash: await hashPassword(password) },
        });
      }
    }
    return;
  }

  const tenant = await prisma.tenant.create({
    data: { name: env.SEED_TENANT_NAME || "Default Tenant" },
  });
  await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email,
      passwordHash: await hashPassword(password),
      role: "owner",
      name: "Seed Admin",
    },
  });
}
