import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

function parseDatabaseUrl(raw) {
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function databaseName(url) {
  return url ? decodeURIComponent(url.pathname.replace(/^\/+/, "")) : "";
}

function normalizeHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return ["127.0.0.1", "localhost", "::1"].includes(host)
    ? "loopback"
    : host;
}

function isLoopbackHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host === "::1") return true;
  const octets = host.split(".");
  return octets.length === 4
    && octets[0] === "127"
    && octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255);
}

function sameDatabase(left, right) {
  if (!left || !right) return false;
  return normalizeHost(left.hostname) === normalizeHost(right.hostname)
    && (left.port || "5432") === (right.port || "5432")
    && databaseName(left) === databaseName(right);
}

const testDatabaseUrl = process.env.PASSWORD_RESET_OUTBOX_TEST_DATABASE_URL;
const applicationDatabaseUrl = process.env.DATABASE_URL;
const parsedTestUrl = parseDatabaseUrl(testDatabaseUrl);
const parsedApplicationUrl = parseDatabaseUrl(applicationDatabaseUrl);
const safeTestDatabase = parsedTestUrl
  && isLoopbackHost(parsedTestUrl.hostname)
  && databaseName(parsedTestUrl).endsWith("_test")
  && (!applicationDatabaseUrl
    || (parsedApplicationUrl && !sameDatabase(parsedTestUrl, parsedApplicationUrl)));

test("requires a dedicated loopback _test database distinct from DATABASE_URL", () => {
  assert.ok(
    safeTestDatabase,
    "Set PASSWORD_RESET_OUTBOX_TEST_DATABASE_URL to a dedicated loopback database ending in _test, distinct from DATABASE_URL.",
  );
});

test("transactional password reset mail outbox repository", {
  skip: !safeTestDatabase,
}, async (t) => {
  const { Pool } = await import("pg");
  const adminPool = new Pool({ connectionString: testDatabaseUrl });
  const schema = `password_reset_outbox_test_${randomUUID().replaceAll("-", "")}`;
  let scopedPool;
  let schemaCreated = false;

  try {
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    const scopedUrl = new URL(testDatabaseUrl);
    scopedUrl.searchParams.set("options", `-csearch_path=${schema}`);
    scopedPool = new Pool({ connectionString: scopedUrl.toString() });

    await scopedPool.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email text NOT NULL
      );
      CREATE TABLE password_resets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash text UNIQUE NOT NULL,
        expires_at timestamptz NOT NULL,
        used_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE password_reset_mail_outbox (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        password_reset_id uuid NOT NULL UNIQUE
          REFERENCES password_resets(id) ON DELETE CASCADE,
        ciphertext text,
        nonce text,
        tag text,
        state text NOT NULL DEFAULT 'pending'
          CHECK (state IN ('pending', 'processing', 'sent', 'cancelled', 'expired', 'failed')),
        attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
        next_attempt_at timestamptz NOT NULL DEFAULT now(),
        lease_until timestamptz,
        expires_at timestamptz NOT NULL,
        error_code text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX password_reset_mail_outbox_claim_idx
        ON password_reset_mail_outbox (state, next_attempt_at, created_at);
    `);

    const query = (text, params = []) => scopedPool.query(text, params);
    const withTransaction = async (fn) => {
      const client = await scopedPool.connect();
      try {
        await client.query("BEGIN");
        const value = await fn(client);
        await client.query("COMMIT");
        return value;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {}
        throw error;
      } finally {
        client.release();
      }
    };
    const { createPasswordResetMailOutboxRepository } = await import(
      "../repositories/passwordResetMailOutbox.repo.js"
    );
    const { hashPasswordResetToken } = await import("../utils/passwordResetToken.js");
    const { decodeRecoveryOutboxKey, decryptRecoveryMailPayload } = await import(
      "../utils/recoveryOutboxCrypto.js"
    );
    const repository = createPasswordResetMailOutboxRepository({ query, withTransaction });
    const key = Buffer.alloc(32, 19).toString("base64");
    const userResult = await query(
      `INSERT INTO users (email) VALUES ('outbox-test@example.invalid') RETURNING id`,
    );
    const userId = userResult.rows[0].id;
    let committedResetId;
    let claimedJobs = [];

    await t.test("commits the reset and encrypted mail payload together", async () => {
      const code = "481205";
      const result = await repository.enqueuePasswordResetMail({
        userId,
        code,
        to: "outbox-test@example.invalid",
        ttlMinutes: 20,
        language: "es",
        key,
      });
      committedResetId = result.passwordResetId;

      const { rows } = await query(
        `SELECT pr.id AS reset_id, pr.token_hash, pr.expires_at,
                o.password_reset_id, o.ciphertext, o.nonce, o.tag
         FROM password_resets pr
         JOIN password_reset_mail_outbox o ON o.password_reset_id = pr.id
         WHERE pr.id = $1`,
        [result.passwordResetId],
      );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].token_hash, hashPasswordResetToken(code));
      assert.equal(rows[0].password_reset_id, result.passwordResetId);
      assert.equal(new Date(rows[0].expires_at).toISOString(), result.expiresAt);
      assert.deepEqual(
        decryptRecoveryMailPayload(
          { ciphertext: rows[0].ciphertext, nonce: rows[0].nonce, tag: rows[0].tag },
          decodeRecoveryOutboxKey(key),
        ),
        {
          to: "outbox-test@example.invalid",
          code,
          ttlMinutes: 20,
          language: "es",
        },
      );
      assert.equal(
        await query(
          `SELECT count(*)::int AS n FROM password_reset_mail_outbox
           WHERE ciphertext LIKE '%' || $1 || '%' OR ciphertext LIKE '%' || $2 || '%'`,
          ["outbox-test@example.invalid", code],
        ).then((value) => value.rows[0].n),
        0,
      );
    });

    await t.test("rolls the reset row back when outbox insertion fails", async () => {
      await query(`
        CREATE FUNCTION reject_outbox_insert() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION 'intentional outbox insertion failure';
        END;
        $$;
        CREATE TRIGGER reject_outbox_insert
          BEFORE INSERT ON password_reset_mail_outbox
          FOR EACH ROW EXECUTE FUNCTION reject_outbox_insert();
      `);
      const before = await query(`SELECT count(*)::int AS n FROM password_resets`);
      await assert.rejects(
        () => repository.enqueuePasswordResetMail({
          userId,
          code: "593017",
          to: "rollback@example.invalid",
          ttlMinutes: 20,
          language: "en",
          key,
        }),
        /intentional outbox insertion failure/,
      );
      const after = await query(`SELECT count(*)::int AS n FROM password_resets`);
      assert.equal(after.rows[0].n, before.rows[0].n);
      await query(`DROP TRIGGER reject_outbox_insert ON password_reset_mail_outbox`);
      await query(`DROP FUNCTION reject_outbox_insert()`);
    });

    await t.test("claims only pending jobs whose resets are unused and unexpired", async () => {
      const expired = await repository.enqueuePasswordResetMail({
        userId, code: "108246", to: "expired@example.invalid",
        ttlMinutes: 20, language: "en", key,
      });
      const used = await repository.enqueuePasswordResetMail({
        userId, code: "208346", to: "used@example.invalid",
        ttlMinutes: 20, language: "en", key,
      });
      const eligible = await repository.enqueuePasswordResetMail({
        userId, code: "308446", to: "eligible@example.invalid",
        ttlMinutes: 20, language: "en", key,
      });
      await query(`UPDATE password_resets SET expires_at = now() - interval '1 minute' WHERE id = $1`, [
        expired.passwordResetId,
      ]);
      await query(`UPDATE password_resets SET used_at = now() WHERE id = $1`, [
        used.passwordResetId,
      ]);

      claimedJobs = await repository.claimPasswordResetMailJobs({ limit: 10, leaseMs: 30_000 });
      assert.deepEqual(
        new Set(claimedJobs.map((job) => job.passwordResetId)),
        new Set([committedResetId, eligible.passwordResetId]),
      );
      const { rows: terminalRows } = await query(
        `SELECT pr.id, o.state, o.ciphertext, o.nonce, o.tag
         FROM password_resets pr JOIN password_reset_mail_outbox o ON o.password_reset_id = pr.id
         WHERE pr.id = ANY($1::uuid[]) ORDER BY pr.id`,
        [[expired.passwordResetId, used.passwordResetId]],
      );
      assert.deepEqual(
        terminalRows.map(({ state }) => state).sort(),
        ["cancelled", "expired"],
      );
      assert.ok(terminalRows.every(({ ciphertext, nonce, tag }) => (
        ciphertext === null && nonce === null && tag === null
      )));
    });

    await t.test("renews and retries leases, then clears ciphertext on terminal states", async () => {
      const sentJob = claimedJobs.find((job) => job.passwordResetId !== committedResetId);
      const retryJob = claimedJobs.find((job) => job.passwordResetId === committedResetId);
      assert.ok(sentJob);
      assert.ok(retryJob);
      const renewedLease = await repository.renewPasswordResetMailLease(
        retryJob.id,
        retryJob.leaseUntil,
        30_000,
      );
      assert.equal(typeof renewedLease, "string");
      assert.equal(await repository.retryPasswordResetMail(retryJob.id, {
        leaseUntil: renewedLease,
        nextAttemptAt: new Date(Date.now() + 60_000),
        errorCode: "temporary_failure",
      }), true);
      const retried = await query(
        `SELECT state, ciphertext, error_code FROM password_reset_mail_outbox WHERE id = $1`,
        [retryJob.id],
      );
      assert.equal(retried.rows[0].state, "pending");
      assert.ok(retried.rows[0].ciphertext);
      assert.equal(retried.rows[0].error_code, "temporary_failure");

      assert.equal(await repository.markPasswordResetMailSent(sentJob.id, sentJob.leaseUntil), true);
      const sent = await query(
        `SELECT state, ciphertext, nonce, tag FROM password_reset_mail_outbox WHERE id = $1`,
        [sentJob.id],
      );
      assert.deepEqual(
        [sent.rows[0].state, sent.rows[0].ciphertext, sent.rows[0].nonce, sent.rows[0].tag],
        ["sent", null, null, null],
      );

      const terminalReset = await repository.enqueuePasswordResetMail({
        userId, code: "708946", to: "terminal@example.invalid",
        ttlMinutes: 20, language: "en", key,
      });
      const [terminalJob] = await repository.claimPasswordResetMailJobs({ limit: 1, leaseMs: 30_000 });
      assert.equal(terminalJob.passwordResetId, terminalReset.passwordResetId);
      assert.equal(await repository.finishPasswordResetMail(terminalJob.id, {
        leaseUntil: terminalJob.leaseUntil,
        status: "failed",
        errorCode: "permanent_failure",
      }), true);
      const failed = await query(
        `SELECT state, ciphertext, nonce, tag FROM password_reset_mail_outbox WHERE id = $1`,
        [terminalJob.id],
      );
      assert.deepEqual(
        [failed.rows[0].state, failed.rows[0].ciphertext, failed.rows[0].nonce, failed.rows[0].tag],
        ["failed", null, null, null],
      );
    });

    await t.test("the current worker may finish an expired lease until a newer claim replaces it", async () => {
      const finishAfterExpiry = await repository.enqueuePasswordResetMail({
        userId, code: "818946", to: "expired-lease@example.invalid",
        ttlMinutes: 20, language: "en", key,
      });
      const [expiredLeaseJob] = await repository.claimPasswordResetMailJobs({ limit: 1, leaseMs: 5 });
      assert.equal(expiredLeaseJob.passwordResetId, finishAfterExpiry.passwordResetId);
      await new Promise((resolve) => setTimeout(resolve, 25));
      assert.equal(await repository.finishPasswordResetMail(expiredLeaseJob.id, {
        leaseUntil: expiredLeaseJob.leaseUntil,
        status: "failed",
        errorCode: "attempt_failed",
      }), true);

      const staleWorkerReset = await repository.enqueuePasswordResetMail({
        userId, code: "918946", to: "reclaimed-lease@example.invalid",
        ttlMinutes: 20, language: "en", key,
      });
      const [oldClaim] = await repository.claimPasswordResetMailJobs({ limit: 1, leaseMs: 5 });
      assert.equal(oldClaim.passwordResetId, staleWorkerReset.passwordResetId);
      await new Promise((resolve) => setTimeout(resolve, 25));
      const [newClaim] = await repository.claimPasswordResetMailJobs({ limit: 1, leaseMs: 30_000 });
      assert.equal(newClaim.passwordResetId, staleWorkerReset.passwordResetId);
      assert.notEqual(newClaim.leaseUntil, oldClaim.leaseUntil);
      assert.equal(await repository.finishPasswordResetMail(oldClaim.id, {
        leaseUntil: oldClaim.leaseUntil,
        status: "cancelled",
        errorCode: "superseded",
      }), false);
      assert.equal(await repository.finishPasswordResetMail(newClaim.id, {
        leaseUntil: newClaim.leaseUntil,
        status: "failed",
        errorCode: "attempt_failed",
      }), true);
    });

    await t.test("concurrent claimant skips a row locked by another transaction", async () => {
      const queued = await repository.enqueuePasswordResetMail({
        userId, code: "608746", to: "locked@example.invalid",
        ttlMinutes: 20, language: "en", key,
      });
      const { rows } = await query(
        `SELECT id FROM password_reset_mail_outbox WHERE password_reset_id = $1`,
        [queued.passwordResetId],
      );
      const blocker = await scopedPool.connect();
      try {
        await blocker.query("BEGIN");
        await blocker.query(
          `SELECT id FROM password_reset_mail_outbox WHERE id = $1 FOR UPDATE`,
          [rows[0].id],
        );
        const jobs = await repository.claimPasswordResetMailJobs({ limit: 1, leaseMs: 30_000 });
        assert.deepEqual(jobs, []);
      } finally {
        await blocker.query("ROLLBACK");
        blocker.release();
      }
    });
  } finally {
    if (scopedPool) await scopedPool.end();
    if (schemaCreated) await adminPool.query(`DROP SCHEMA "${schema}" CASCADE`);
    await adminPool.end();
  }
});
