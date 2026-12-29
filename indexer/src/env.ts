import "dotenv/config";
import { z } from "zod";

const isPlaceholderSecret = (value: string) =>
  value.length < 24 || /replace-me|changeme/i.test(value);

const Env = z
  .object({
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    SOLANA_RPC_URL: z.string().url(),
    LEGACYVAULT_PROGRAM_ID: z.string().min(1),

    INDEXER_HTTP_PORT: z.string().default("8787"),
    INDEXER_ENABLE_WS_LOGS: z.string().default("true"),
    INDEXER_ENABLE_HELIUS_WEBHOOK: z.string().default("false"),
    HELIUS_WEBHOOK_AUTH: z.string().optional(),
    INDEXER_BACKFILL_ON_BOOT: z.string().default("false"),
    INDEXER_BACKFILL_LIMIT: z.string().default("200")
  })
  .superRefine((value, ctx) => {
    if (value.INDEXER_ENABLE_HELIUS_WEBHOOK === "true") {
      if (!value.HELIUS_WEBHOOK_AUTH || isPlaceholderSecret(value.HELIUS_WEBHOOK_AUTH)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["HELIUS_WEBHOOK_AUTH"],
          message:
            "HELIUS_WEBHOOK_AUTH must be a strong non-placeholder secret (24+ chars) when INDEXER_ENABLE_HELIUS_WEBHOOK=true"
        });
      }
    }
  });

export const env = Env.parse(process.env);
