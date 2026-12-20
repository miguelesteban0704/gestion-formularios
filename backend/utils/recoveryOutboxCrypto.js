import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const GCM_ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

function strictBase64(value) {
  if (typeof value !== "string" || value.length === 0) return null;
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;

  const bytes = Buffer.from(value, "base64");
  if (bytes.toString("base64") !== value) return null;
  return bytes;
}

export function decodeRecoveryOutboxKey(raw) {
  if (raw === undefined || raw === null || raw === "") {
    throw new Error("RECOVERY_OUTBOX_ENCRYPTION_KEY is missing");
  }

  const key = strictBase64(raw);
  if (!key) {
    throw new Error("RECOVERY_OUTBOX_ENCRYPTION_KEY must be valid Base64");
  }
  if (key.length !== KEY_BYTES) {
    throw new Error("RECOVERY_OUTBOX_ENCRYPTION_KEY must encode exactly 32 bytes");
  }
  return key;
}

export function isRecoveryOutboxKeyValid(raw) {
  const key = strictBase64(raw);
  return key !== null && key.length === KEY_BYTES;
}

function requireKey(key) {
  if (!Buffer.isBuffer(key) || key.length !== KEY_BYTES) {
    throw new Error("Recovery outbox encryption key must be exactly 32 bytes");
  }
  return key;
}

function decodeEnvelopeField(value, fieldName) {
  const bytes = strictBase64(value);
  if (!bytes) {
    throw new Error(`Recovery outbox envelope has malformed ${fieldName}`);
  }
  return bytes;
}

export function encryptRecoveryMailPayload(payload, key) {
  requireKey(key);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Recovery mail payload must be an object");
  }

  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(GCM_ALGORITHM, key, nonce);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  if (tag.length !== TAG_BYTES) {
    throw new Error("Invalid AES-GCM authentication tag length");
  }

  return {
    ciphertext: ciphertext.toString("base64"),
    nonce: nonce.toString("base64"),
    tag: tag.toString("base64"),
  };
}

export function decryptRecoveryMailPayload(envelope, key) {
  requireKey(key);
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    throw new Error("Recovery outbox envelope must be an object");
  }

  const ciphertext = decodeEnvelopeField(envelope.ciphertext, "ciphertext");
  const nonce = decodeEnvelopeField(envelope.nonce, "nonce");
  const tag = decodeEnvelopeField(envelope.tag, "tag");

  if (nonce.length !== NONCE_BYTES) {
    throw new Error("Recovery outbox nonce must be exactly 12 bytes");
  }
  if (tag.length !== TAG_BYTES) {
    throw new Error("Recovery outbox tag must be exactly 16 bytes");
  }

  try {
    const decipher = createDecipheriv(GCM_ALGORITHM, key, nonce);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const payload = JSON.parse(plaintext.toString("utf8"));
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Decrypted recovery mail payload must be an object");
    }
    return payload;
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error("Recovery outbox payload is not valid JSON");
    }
    throw new Error("Recovery mail payload authentication failed");
  }
}
