import { randomUUID } from "node:crypto";

export interface NonceRecord {
  nonce: string;
  wallet: string;
  issuedAt: string;
  expirationTime: string;
  expiresAt: number;
}

const NONCE_TTL_MS = 5 * 60 * 1000;
const MAX_NONCES = 10_000;

const nonces = new Map<string, NonceRecord>();

function prune(now: number) {
  for (const [key, record] of nonces) {
    if (record.expiresAt <= now) nonces.delete(key);
  }
}

export function issueNonce(wallet: string, now = Date.now()): NonceRecord {
  prune(now);
  if (nonces.size >= MAX_NONCES) {
    const oldest = nonces.keys().next().value;
    if (oldest !== undefined) nonces.delete(oldest);
  }
  const nonce = randomUUID().replace(/-/g, "");
  const record: NonceRecord = {
    nonce,
    wallet,
    issuedAt: new Date(now).toISOString(),
    expirationTime: new Date(now + NONCE_TTL_MS).toISOString(),
    expiresAt: now + NONCE_TTL_MS
  };
  nonces.set(nonce, record);
  return record;
}

/**
 * Validate and atomically consume a nonce. A nonce is bound to one wallet and
 * issued-at value and can be used once before it expires.
 */
export function consumeNonce(args: {
  nonce: string;
  wallet: string;
  issuedAt: string;
  expirationTime: string;
  now?: number;
}): boolean {
  const now = args.now ?? Date.now();
  const record = nonces.get(args.nonce);
  if (!record) return false;
  if (record.expiresAt <= now) {
    nonces.delete(args.nonce);
    return false;
  }
  if (
    record.wallet !== args.wallet ||
    record.issuedAt !== args.issuedAt ||
    record.expirationTime !== args.expirationTime
  ) {
    return false;
  }
  nonces.delete(args.nonce);
  return true;
}

export function clearNoncesForTests() {
  nonces.clear();
}
