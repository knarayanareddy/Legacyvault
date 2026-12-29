import "dotenv/config";
import { z } from "zod";

const isProduction = process.env.NODE_ENV === "production";

const Env = z
  .object({
    NODE_ENV: z.string().default("development"),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    SOLANA_RPC_URL: z.string().url().default("https://api.devnet.solana.com"),
    SOLANA_RPC_URLS: z.string().min(1).optional(),
    LEGACYVAULT_PROGRAM_ID: z.string().min(1),

    API_HTTP_PORT: z.string().default("8788"),
    API_JWT_SECRET: z.string().min(1),
    API_DOMAIN: z.string().min(1),
    API_ORIGIN: z.string().url().optional(),
    API_HOST: z.string().default("127.0.0.1"),
    API_SESSION_TTL_SECS: z.string().default("604800")
  })
  .superRefine((value, ctx) => {
    const secret = value.API_JWT_SECRET;
    if (isProduction) {
      if (secret.length < 32 || /replace-me|changeme|secret/i.test(secret)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["API_JWT_SECRET"],
          message: "API_JWT_SECRET must be a strong non-placeholder secret (32+ chars) in production"
        });
      }
      if (/replace-me/i.test(value.LEGACYVAULT_PROGRAM_ID)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["LEGACYVAULT_PROGRAM_ID"],
          message: "LEGACYVAULT_PROGRAM_ID must be configured in production"
        });
      }
    }
  })
  .transform((value) => ({
    ...value,
    SOLANA_RPC_URLS: value.SOLANA_RPC_URLS ?? value.SOLANA_RPC_URL,
    API_ORIGIN: value.API_ORIGIN ?? `http://${value.API_DOMAIN}`
  }));

export const env = Env.parse(process.env);
