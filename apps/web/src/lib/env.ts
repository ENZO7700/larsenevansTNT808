import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  SESSION_SECRET: z.string().min(32),
  ENCRYPTION_MASTER_KEY: z.string().min(32),
  PUBLIC_BASE_URL: z.string().url(),
  MISTRAL_API_KEY: z.string().optional().default(""),
  MISTRAL_MODEL: z.string().default("mistral-small-latest"),
  THREAT_INTEL_MODE: z.enum(["disabled", "community", "commercial"]).default("disabled"),
  ABUSECH_AUTH_KEY: z.string().optional().default(""),
  VIRUSTOTAL_API_KEY: z.string().optional().default(""),
  HMAC_TIMESTAMP_WINDOW_SEC: z.coerce.number().int().positive().default(300),
  SEED_ADMIN_EMAIL: z.string().email().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),
  SEED_TENANT_NAME: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${msg}`);
  }
  cached = parsed.data;
  return cached;
}

export function tryGetEnv(): Env | null {
  try {
    return getEnv();
  } catch {
    return null;
  }
}
