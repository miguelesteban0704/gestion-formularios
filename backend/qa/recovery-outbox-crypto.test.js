import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeRecoveryOutboxKey,
  decryptRecoveryMailPayload,
  encryptRecoveryMailPayload,
} from "../utils/recoveryOutboxCrypto.js";

const validKey = Buffer.alloc(32, 7).toString("base64");

test("round-trips a recovery mail payload", () => {
  const key = decodeRecoveryOutboxKey(validKey);
  const payload = {
    to: "person@example.com",
    code: "123456",
    ttlMinutes: 60,
    language: "es",
  };

  const envelope = encryptRecoveryMailPayload(payload, key);

  assert.deepEqual(decryptRecoveryMailPayload(envelope, key), payload);
  assert.equal(envelope.nonce.length, 16);
  assert.equal(envelope.tag.length, 24);
});

test("uses a fresh nonce for repeated encryption", () => {
  const key = decodeRecoveryOutboxKey(validKey);
  const payload = { to: "person@example.com", code: "123456", ttlMinutes: 60, language: "es" };

  const first = encryptRecoveryMailPayload(payload, key);
  const second = encryptRecoveryMailPayload(payload, key);

  assert.notEqual(first.nonce, second.nonce);
});

test("rejects modified ciphertext and tags", () => {
  const key = decodeRecoveryOutboxKey(validKey);
  const envelope = encryptRecoveryMailPayload(
    { to: "person@example.com", code: "123456", ttlMinutes: 60, language: "es" },
    key,
  );

  const ciphertextBytes = Buffer.from(envelope.ciphertext, "base64");
  ciphertextBytes[0] ^= 1;
  assert.throws(
    () => decryptRecoveryMailPayload({ ...envelope, ciphertext: ciphertextBytes.toString("base64") }, key),
    /authentication|unsupported|decoding/i,
  );

  const tagBytes = Buffer.from(envelope.tag, "base64");
  tagBytes[0] ^= 1;
  assert.throws(
    () => decryptRecoveryMailPayload({ ...envelope, tag: tagBytes.toString("base64") }, key),
    /authentication|unsupported|decoding/i,
  );
});

test("rejects missing, malformed, and wrong-length keys", () => {
  assert.throws(() => decodeRecoveryOutboxKey(undefined), /missing/i);
  assert.throws(() => decodeRecoveryOutboxKey(""), /missing/i);
  assert.throws(() => decodeRecoveryOutboxKey("not base64%%%"), /base64/i);
  assert.throws(() => decodeRecoveryOutboxKey(Buffer.alloc(31).toString("base64")), /32 bytes/i);
});
