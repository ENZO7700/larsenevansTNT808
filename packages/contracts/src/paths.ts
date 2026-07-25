import { z } from "zod";

/**
 * Relative path under WordPress ABSPATH.
 * Rejects absolute paths, Windows drives, null bytes, and ".." segments.
 */
export const RelativePathSchema = z
  .string()
  .min(1)
  .max(4096)
  .refine((p) => !p.includes("\0"), { message: "null byte not allowed" })
  .refine((p) => !p.startsWith("/"), { message: "absolute Unix path not allowed" })
  .refine((p) => !/^[a-zA-Z]:[\\/]/.test(p), {
    message: "Windows drive path not allowed",
  })
  .refine((p) => !p.split(/[/\\]/).includes(".."), {
    message: "path traversal not allowed",
  })
  .refine((p) => !p.includes("\\"), { message: "backslashes not allowed" });

export type RelativePath = z.infer<typeof RelativePathSchema>;

export const Sha256Schema = z
  .string()
  .regex(/^[a-f0-9]{64}$/i, "must be hex SHA-256");

export const UuidSchema = z.string().uuid();
