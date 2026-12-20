import assert from "node:assert/strict";
import test from "node:test";
import { createPasswordResetMailOutboxRepository } from "../repositories/passwordResetMailOutbox.repo.js";

const jobId = "outbox-job";
const leaseToken = "2026-12-17 18:00:00.123456+00";
const replacementLeaseToken = "2026-12-17 18:01:00.654321+00";

function createHarness({
  currentLease = leaseToken,
  leaseExpired = false,
  claimedLease = leaseToken,
} = {}) {
  const statements = [];
  let state = "processing";
  let lease = currentLease;
  const client = {
    async query(sql) {
      if (sql.includes("WITH candidates AS")) {
        return {
          rows: [{
            id: jobId,
            password_reset_id: "reset-id",
            user_id: "user-id",
            ciphertext: "ciphertext",
            nonce: "nonce",
            tag: "tag",
            attempts: 1,
            lease_until: claimedLease,
            expires_at: "2026-12-18T00:00:00.000Z",
          }],
        };
      }
      return { rows: [] };
    },
  };
  const query = async (sql, params) => {
    statements.push({ sql, params });
    const [id, providedLease] = params;
    if (id !== jobId) return { rows: [] };

    if (sql.includes("SET lease_until = now()")) {
      const valid = state === "processing"
        && providedLease === lease
        && !leaseExpired;
      if (!valid) return { rows: [] };
      lease = replacementLeaseToken;
      return { rows: [{ lease_until: replacementLeaseToken }] };
    }

    const matchesLease = providedLease === lease;
    if (sql.includes("SET state = 'sent'") && state === "processing" && matchesLease) {
      state = "sent";
      return { rows: [{ id }] };
    }
    if (sql.includes("SET state = 'pending'") && state === "processing" && matchesLease) {
      state = "pending";
      return { rows: [{ id }] };
    }
    if (sql.includes("SET state = $3") && state === "processing" && matchesLease) {
      state = params[2];
      return { rows: [{ id }] };
    }
    return { rows: [] };
  };
  const withTransaction = (fn) => fn(client);
  return {
    repository: createPasswordResetMailOutboxRepository({ query, withTransaction }),
    statements,
    setLease(nextLease, { expired = false, nextState = "processing" } = {}) {
      lease = nextLease;
      leaseExpired = expired;
      state = nextState;
    },
  };
}

test("claim returns the exact database lease token without converting its precision", async () => {
  const harness = createHarness();
  const [job] = await harness.repository.claimPasswordResetMailJobs({ limit: 1, leaseMs: 30_000 });

  assert.equal(job.leaseUntil, leaseToken);
});

test("renewal requires the current unexpired token and returns its replacement", async () => {
  const harness = createHarness();

  assert.equal(await harness.repository.renewPasswordResetMailLease(jobId, "stale-token", 30_000), null);
  harness.setLease(leaseToken, { expired: true });
  assert.equal(await harness.repository.renewPasswordResetMailLease(jobId, leaseToken, 30_000), null);
  harness.setLease(leaseToken);
  assert.equal(
    await harness.repository.renewPasswordResetMailLease(jobId, leaseToken, 30_000),
    replacementLeaseToken,
  );

  const statement = harness.statements.at(-1);
  assert.match(statement.sql, /lease_until\s*=\s*\$2/);
  assert.match(statement.sql, /lease_until\s*>\s*now\(\)/);
  assert.deepEqual(statement.params, [jobId, leaseToken, 30_000]);
});

test("sent, retry, and finish operations fence mutations with the exact lease token", async () => {
  const harness = createHarness({ leaseExpired: true });

  assert.equal(await harness.repository.markPasswordResetMailSent(jobId, leaseToken), true);
  let statement = harness.statements.at(-1);
  assert.deepEqual(statement.params, [jobId, leaseToken]);
  assert.match(statement.sql, /lease_until\s*=\s*\$2/);
  assert.doesNotMatch(statement.sql, /lease_until\s*>\s*now\(\)/);

  harness.setLease(leaseToken, { expired: true });
  assert.equal(await harness.repository.retryPasswordResetMail(jobId, {
    leaseUntil: leaseToken,
    nextAttemptAt: "2026-12-17T19:00:00.000Z",
    errorCode: "transient_failure",
  }), true);
  statement = harness.statements.at(-1);
  assert.deepEqual(statement.params, [
    jobId,
    leaseToken,
    "2026-12-17T19:00:00.000Z",
    "transient_failure",
  ]);
  assert.match(statement.sql, /lease_until\s*=\s*\$2/);
  assert.doesNotMatch(statement.sql, /lease_until\s*>\s*now\(\)/);

  harness.setLease(leaseToken, { expired: true });
  assert.equal(await harness.repository.finishPasswordResetMail(jobId, {
    leaseUntil: leaseToken,
    status: "failed",
    errorCode: "permanent_failure",
  }), true);
  statement = harness.statements.at(-1);
  assert.deepEqual(statement.params, [jobId, leaseToken, "failed", "permanent_failure"]);
  assert.match(statement.sql, /lease_until\s*=\s*\$2/);
  assert.doesNotMatch(statement.sql, /lease_until\s*>\s*now\(\)/);
});

test("an expired owner may finalize until reclaim, but its stale token cannot mutate afterward", async () => {
  const harness = createHarness({ leaseExpired: true });

  assert.equal(await harness.repository.finishPasswordResetMail(jobId, {
    leaseUntil: leaseToken,
    status: "failed",
    errorCode: "permanent_failure",
  }), true);

  harness.setLease(replacementLeaseToken);
  assert.equal(await harness.repository.renewPasswordResetMailLease(jobId, leaseToken, 30_000), null);
  assert.equal(await harness.repository.markPasswordResetMailSent(jobId, leaseToken), false);
  assert.equal(await harness.repository.retryPasswordResetMail(jobId, {
    leaseUntil: leaseToken,
    nextAttemptAt: "2026-12-17T19:00:00.000Z",
    errorCode: "transient_failure",
  }), false);
  assert.equal(await harness.repository.finishPasswordResetMail(jobId, {
    leaseUntil: leaseToken,
    status: "cancelled",
    errorCode: "superseded",
  }), false);
  const staleStatement = harness.statements.at(-1);
  assert.deepEqual(staleStatement.params, [jobId, leaseToken, "cancelled", "superseded"]);
  assert.match(staleStatement.sql, /lease_until\s*=\s*\$2/);
});
