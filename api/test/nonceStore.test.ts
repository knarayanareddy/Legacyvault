import test from "node:test";
import assert from "node:assert/strict";
import { clearNoncesForTests, consumeNonce, issueNonce } from "../src/nonceStore";

test("nonce is single-use and wallet-bound", () => {
  clearNoncesForTests();
  const record = issueNonce("WalletA", 1_000);
  assert.equal(
    consumeNonce({
      nonce: record.nonce,
      wallet: "WalletB",
      issuedAt: record.issuedAt,
      expirationTime: record.expirationTime,
      now: 1_001
    }),
    false
  );
  assert.equal(
    consumeNonce({
      nonce: record.nonce,
      wallet: "WalletA",
      issuedAt: record.issuedAt,
      expirationTime: record.expirationTime,
      now: 1_001
    }),
    true
  );
  assert.equal(
    consumeNonce({
      nonce: record.nonce,
      wallet: "WalletA",
      issuedAt: record.issuedAt,
      expirationTime: record.expirationTime,
      now: 1_002
    }),
    false
  );
});

test("nonce expires and rejects mismatched issuedAt/expirationTime", () => {
  clearNoncesForTests();
  const record = issueNonce("WalletA", 1_000);
  assert.equal(
    consumeNonce({
      nonce: record.nonce,
      wallet: "WalletA",
      issuedAt: "wrong",
      expirationTime: record.expirationTime,
      now: 1_001
    }),
    false
  );
  assert.equal(
    consumeNonce({
      nonce: record.nonce,
      wallet: "WalletA",
      issuedAt: record.issuedAt,
      expirationTime: "wrong",
      now: 1_001
    }),
    false
  );
  assert.equal(
    consumeNonce({
      nonce: record.nonce,
      wallet: "WalletA",
      issuedAt: record.issuedAt,
      expirationTime: record.expirationTime,
      now: record.expiresAt + 1
    }),
    false
  );
});
