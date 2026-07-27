import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  ENCRYPTION_MASTER_KEY: z.string().min(32),
  MISTRAL_API_KEY: z.string().optional().default(""),
  MISTRAL_MODEL: z.string().default("mistral-small-latest"),
  THREAT_INTEL_MODE: z.enum(["disabled", "community", "commercial"]).default("disabled"),
  ABUSECH_AUTH_KEY: z.string().optional().default(""),
  VIRUSTOTAL_API_KEY: z.string().optional().default(""),
  RESEND_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().optional().default(""),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
});

export type WorkerEnv = z.infer<typeof EnvSchema>;

export function getWorkerEnv(): WorkerEnv {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }
  return parsed.data;
}
