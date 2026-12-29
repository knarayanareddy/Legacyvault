import express from "express";
import { z } from "zod";
import { PublicKey } from "@solana/web3.js";
import { buildSiwsMessage, defaultStatement } from "../siws";
import { createSession, createJwt, verifySignature } from "../auth";
import { env } from "../env";
import { consumeNonce, issueNonce } from "../nonceStore";

export const authRouter = express.Router();

const NonceResp = z.object({
  nonce: z.string(),
  issuedAt: z.string(),
  expirationTime: z.string(),
  message: z.string()
});

function canonicalUri() {
  return env.API_ORIGIN ?? `http://${env.API_DOMAIN}`;
}

function canonicalMessage(args: {
  wallet: string;
  nonce: string;
  issuedAt: string;
  expirationTime: string;
}) {
  return buildSiwsMessage({
    domain: env.API_DOMAIN,
    address: args.wallet,
    statement: defaultStatement(),
    uri: canonicalUri(),
    version: "1",
    chainId: "solana:devnet",
    nonce: args.nonce,
    issuedAt: args.issuedAt,
    expirationTime: args.expirationTime
  });
}

authRouter.post("/nonce", express.json(), async (req, res) => {
  const parsed = z.object({ wallet: z.string().min(1) }).safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: "wallet is required" });
  }

  let wallet: string;
  try {
    wallet = new PublicKey(parsed.data.wallet).toBase58();
  } catch {
    return res.status(400).json({ ok: false, error: "invalid wallet address" });
  }

  const record = issueNonce(wallet);
  const expirationTime = record.expirationTime;
  const message = canonicalMessage({
    wallet,
    nonce: record.nonce,
    issuedAt: record.issuedAt,
    expirationTime
  });

  res.json(
    NonceResp.parse({
      nonce: record.nonce,
      issuedAt: record.issuedAt,
      expirationTime,
      message
    })
  );
});

authRouter.post("/verify", express.json(), async (req, res) => {
  const parsed = z
    .object({
      wallet: z.string().min(1),
      message: z.string().min(1),
      signatureBase58: z.string().min(1),
      nonce: z.string().min(1),
      issuedAt: z.string().min(1),
      expirationTime: z.string().min(1)
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false });
  const body = parsed.data;

  let wallet: string;
  try {
    wallet = new PublicKey(body.wallet).toBase58();
  } catch {
    return res.status(401).json({ ok: false });
  }
  if (wallet !== body.wallet) return res.status(401).json({ ok: false });

  const expectedMessage = canonicalMessage({
    wallet,
    nonce: body.nonce,
    issuedAt: body.issuedAt,
    expirationTime: body.expirationTime
  });
  if (body.message !== expectedMessage) return res.status(401).json({ ok: false });

  let ok = false;
  try {
    ok = await verifySignature({
      message: body.message,
      signatureBase58: body.signatureBase58,
      publicKey: wallet
    });
  } catch {
    ok = false;
  }
  if (!ok) return res.status(401).json({ ok: false });

  // Consume only after the signature succeeds. The delete is atomic, so a
  // concurrent replay of the same valid signature can succeed at most once.
  if (!consumeNonce({ nonce: body.nonce, wallet, issuedAt: body.issuedAt, expirationTime: body.expirationTime })) {
    return res.status(401).json({ ok: false, error: "invalid or expired nonce" });
  }

  const ttl = Number(env.API_SESSION_TTL_SECS);
  const { jti, expiresAt } = await createSession(wallet, ttl);
  const token = createJwt({ wallet, jti, expSec: ttl });

  res.json({ ok: true, token, expiresAt: expiresAt.toISOString() });
});
