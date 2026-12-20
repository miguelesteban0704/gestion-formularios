import {
  decodeRecoveryOutboxKey,
  encryptRecoveryMailPayload,
} from "../utils/recoveryOutboxCrypto.js";
import { hashPasswordResetToken } from "../utils/passwordResetToken.js";

function requirePositiveInteger(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive integer`);
  }
}

function requireLeaseToken(value) {
  if (typeof value !== "string" || !value) {
    throw new TypeError("leaseUntil must be the lease token returned by the claim");
  }
}

function resolveKey(key) {
  return Buffer.isBuffer(key) ? key : decodeRecoveryOutboxKey(key);
}

function safeErrorCode(errorCode) {
  if (errorCode == null || errorCode === "") return null;
  if (typeof errorCode !== "string" || errorCode.length > 80 || !/^[a-z][a-z0-9_:-]*$/i.test(errorCode)) {
    throw new TypeError("errorCode must be a safe identifier");
  }
  return errorCode;
}

function mapJob(row) {
  return {
    id: row.id,
    passwordResetId: row.password_reset_id,
    userId: row.user_id,
    ciphertext: row.ciphertext,
    nonce: row.nonce,
    tag: row.tag,
    attempts: row.attempts,
    leaseUntil: row.lease_until,
    expiresAt: row.expires_at,
  };
}

export function createPasswordResetMailOutboxRepository({ query, withTransaction }) {
  if (typeof query !== "function" || typeof withTransaction !== "function") {
    throw new TypeError("Password reset mail outbox repository requires query and withTransaction");
  }

  async function enqueuePasswordResetMail({ userId, code, to, ttlMinutes, language, key }) {
    requirePositiveInteger(ttlMinutes, "ttlMinutes");
    if (!userId || typeof code !== "string" || !code || typeof to !== "string" || !to) {
      throw new TypeError("userId, code, and recipient are required");
    }
    if (typeof language !== "string" || !language) {
      throw new TypeError("language is required");
    }

    const envelope = encryptRecoveryMailPayload(
      { to, code, ttlMinutes, language },
      resolveKey(key),
    );
    const tokenHash = hashPasswordResetToken(code);

    return withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO password_resets (user_id, token_hash, expires_at)
         VALUES ($1, $2, now() + ($3 * interval '1 minute'))
         RETURNING id, expires_at`,
        [userId, tokenHash, ttlMinutes],
      );
      const reset = rows[0];
      await client.query(
        `INSERT INTO password_reset_mail_outbox
           (password_reset_id, ciphertext, nonce, tag, expires_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          reset.id,
          envelope.ciphertext,
          envelope.nonce,
          envelope.tag,
          reset.expires_at,
        ],
      );
      return {
        passwordResetId: reset.id,
        expiresAt: new Date(reset.expires_at).toISOString(),
      };
    });
  }

  async function claimPasswordResetMailJobs({ limit, leaseMs }) {
    requirePositiveInteger(limit, "limit");
    requirePositiveInteger(leaseMs, "leaseMs");

    return withTransaction(async (client) => {
      await client.query(
        `UPDATE password_reset_mail_outbox o
         SET state = CASE
               WHEN o.expires_at <= now() OR pr.expires_at <= now() THEN 'expired'
               ELSE 'cancelled'
             END,
             ciphertext = NULL, nonce = NULL, tag = NULL,
             lease_until = NULL, error_code = NULL, updated_at = now()
         FROM password_resets pr
         WHERE pr.id = o.password_reset_id
           AND o.state IN ('pending', 'processing')
           AND (pr.used_at IS NOT NULL OR o.expires_at <= now() OR pr.expires_at <= now())`,
      );

      const { rows } = await client.query(
        `WITH candidates AS (
           SELECT o.id
           FROM password_reset_mail_outbox o
           JOIN password_resets pr ON pr.id = o.password_reset_id
           WHERE pr.used_at IS NULL
             AND pr.expires_at > now()
             AND o.expires_at > now()
             AND (
               (o.state = 'pending' AND o.next_attempt_at <= now())
               OR (o.state = 'processing' AND (o.lease_until IS NULL OR o.lease_until <= now()))
             )
           ORDER BY o.next_attempt_at, o.created_at, o.id
           LIMIT $1
             FOR UPDATE OF o SKIP LOCKED
         )
         UPDATE password_reset_mail_outbox o
         SET state = 'processing',
             attempts = o.attempts + 1,
             lease_until = now() + ($2 * interval '1 millisecond'),
             updated_at = now()
         FROM candidates c, password_resets pr
         WHERE o.id = c.id AND pr.id = o.password_reset_id
         RETURNING o.id, o.password_reset_id, pr.user_id, o.ciphertext,
                   o.nonce, o.tag, o.attempts, o.lease_until::text AS lease_until,
                   o.expires_at`,
        [limit, leaseMs],
      );
      return rows.map(mapJob);
    });
  }

  async function renewPasswordResetMailLease(id, leaseUntil, leaseMs) {
    requireLeaseToken(leaseUntil);
    requirePositiveInteger(leaseMs, "leaseMs");
    const { rows } = await query(
      `UPDATE password_reset_mail_outbox
       SET lease_until = now() + ($3 * interval '1 millisecond'), updated_at = now()
       WHERE id = $1 AND state = 'processing'
         AND lease_until = $2::timestamptz AND lease_until > now()
       RETURNING lease_until::text AS lease_until`,
      [id, leaseUntil, leaseMs],
    );
    return rows[0]?.lease_until || null;
  }

  async function markPasswordResetMailSent(id, leaseUntil) {
    requireLeaseToken(leaseUntil);
    const { rows } = await query(
      `UPDATE password_reset_mail_outbox
       SET state = 'sent', ciphertext = NULL, nonce = NULL, tag = NULL,
           lease_until = NULL, error_code = NULL, updated_at = now()
       WHERE id = $1 AND state = 'processing' AND lease_until = $2::timestamptz
       RETURNING id`,
      [id, leaseUntil],
    );
    return rows.length > 0;
  }

  async function getPasswordResetMailEligibility(passwordResetId) {
    const { rows } = await query(
      `SELECT CASE
         WHEN used_at IS NOT NULL THEN 'used'
         WHEN expires_at <= now() THEN 'expired'
         ELSE 'valid'
       END AS status
       FROM password_resets
       WHERE id = $1`,
      [passwordResetId],
    );
    return rows[0]?.status || "missing";
  }

  async function retryPasswordResetMail(id, { leaseUntil, nextAttemptAt, errorCode }) {
    requireLeaseToken(leaseUntil);
    const safeCode = safeErrorCode(errorCode);
    if (!nextAttemptAt || Number.isNaN(new Date(nextAttemptAt).getTime())) {
      throw new TypeError("nextAttemptAt must be a valid date");
    }
    const { rows } = await query(
      `UPDATE password_reset_mail_outbox
       SET state = 'pending', next_attempt_at = $3, lease_until = NULL,
           error_code = $4, updated_at = now()
       WHERE id = $1 AND state = 'processing' AND lease_until = $2::timestamptz
       RETURNING id`,
      [id, leaseUntil, new Date(nextAttemptAt).toISOString(), safeCode],
    );
    return rows.length > 0;
  }

  async function finishPasswordResetMail(id, { leaseUntil, status, errorCode }) {
    requireLeaseToken(leaseUntil);
    if (!["cancelled", "expired", "failed"].includes(status)) {
      throw new TypeError("status must be cancelled, expired, or failed");
    }
    const safeCode = safeErrorCode(errorCode);
    const { rows } = await query(
      `UPDATE password_reset_mail_outbox
       SET state = $3, ciphertext = NULL, nonce = NULL, tag = NULL,
           lease_until = NULL, error_code = $4, updated_at = now()
       WHERE id = $1 AND state = 'processing' AND lease_until = $2::timestamptz
       RETURNING id`,
      [id, leaseUntil, status, safeCode],
    );
    return rows.length > 0;
  }

  return {
    enqueuePasswordResetMail,
    claimPasswordResetMailJobs,
    renewPasswordResetMailLease,
    markPasswordResetMailSent,
    getPasswordResetMailEligibility,
    retryPasswordResetMail,
    finishPasswordResetMail,
  };
}

async function defaultRepository() {
  const db = await import("../config/db.js");
  return createPasswordResetMailOutboxRepository(db);
}

export async function enqueuePasswordResetMail(input) {
  return (await defaultRepository()).enqueuePasswordResetMail(input);
}

export async function claimPasswordResetMailJobs(input) {
  return (await defaultRepository()).claimPasswordResetMailJobs(input);
}

export async function renewPasswordResetMailLease(id, leaseUntil, leaseMs) {
  return (await defaultRepository()).renewPasswordResetMailLease(id, leaseUntil, leaseMs);
}

export async function markPasswordResetMailSent(id, leaseUntil) {
  return (await defaultRepository()).markPasswordResetMailSent(id, leaseUntil);
}

export async function getPasswordResetMailEligibility(passwordResetId) {
  return (await defaultRepository()).getPasswordResetMailEligibility(passwordResetId);
}

export async function retryPasswordResetMail(id, input) {
  return (await defaultRepository()).retryPasswordResetMail(id, input);
}

export async function finishPasswordResetMail(id, input) {
  return (await defaultRepository()).finishPasswordResetMail(id, input);
}
