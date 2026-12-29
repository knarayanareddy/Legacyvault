import express from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "../env";
import { decodeAnchorEvents } from "../decode";
import { persistEvents } from "../handlers/eventsToDb";
import { programId } from "../anchor";

const WebhookTxSchema = z
  .object({
    signature: z.string().min(1).max(200).optional(),
    slot: z.union([z.number().int().nonnegative(), z.string().regex(/^\d+$/)]).optional(),
    blockTime: z.number().int().nullable().optional(),
    transaction: z
      .object({
        signatures: z.array(z.string()).optional(),
        meta: z.object({ logMessages: z.array(z.string()).optional() }).passthrough().optional()
      })
      .passthrough()
      .optional(),
    meta: z.object({ logMessages: z.array(z.string()).optional() }).passthrough().optional()
  })
  .passthrough();

function digest(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

export function isHeliusAuthorized(header: string | string[] | undefined): boolean {
  const configured = env.HELIUS_WEBHOOK_AUTH;
  if (!configured) return false;
  const provided = Array.isArray(header) ? header[0] : header;
  if (!provided || provided.length === 0) return false;
  return timingSafeEqual(digest(provided), digest(configured));
}

/**
 * Helius webhooks can be configured with an authHeader that Helius includes
 * in deliveries; validate it here. The route fails closed when no strong secret
 * is configured.
 */
export function heliusWebhookRouter() {
  const router = express.Router();

  router.post("/helius", express.json({ limit: "2mb" }), async (req, res) => {
    try {
      if (!isHeliusAuthorized(req.headers["authorization"])) {
        return res.status(401).json({ ok: false });
      }

      const payload = req.body;
      if (payload === null || typeof payload !== "object") {
        return res.status(400).json({ ok: false, error: "invalid payload" });
      }
      const txs = Array.isArray(payload) ? payload : [payload];
      if (txs.length === 0) return res.json({ ok: true });
      if (txs.length > 100) {
        return res.status(413).json({ ok: false, error: "too many transactions" });
      }

      for (const rawTx of txs) {
        const parsed = WebhookTxSchema.safeParse(rawTx);
        if (!parsed.success) continue;
        const tx = parsed.data;
        const signature = tx.signature ?? tx.transaction?.signatures?.[0];
        const logs: string[] =
          tx.transaction?.meta?.logMessages ?? tx.meta?.logMessages ?? [];
        if (!signature || logs.length === 0) continue;

        // only keep txs that actually mention the program id in logs (cheap filter)
        if (!logs.some((l) => l.includes(programId.toBase58()))) continue;

        const events = decodeAnchorEvents(logs);
        if (events.length === 0) continue;

        const slotValue = typeof tx.slot === "string" ? BigInt(tx.slot) : BigInt(tx.slot ?? 0);
        await persistEvents({
          signature,
          slot: slotValue,
          programId: programId.toBase58(),
          blockTime: tx.blockTime ? BigInt(tx.blockTime) : null,
          events
        });
      }

      res.json({ ok: true });
    } catch (e) {
      console.error("[indexer][heliusWebhook] error", e);
      res.status(500).json({ ok: false });
    }
  });

  return router;
}
