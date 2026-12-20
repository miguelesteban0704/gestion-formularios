const POLL_INTERVAL_MS = 1000;
const BATCH_SIZE = 10;
const LEASE_MS = 120_000;
const LEASE_RENEW_INTERVAL_MS = 30_000;
const MAX_ATTEMPTS = 5;
const RETRY_BACKOFF_MS = [2000, 4000, 8000, 16000];

function isExpired(job, now) {
  const expiresAt = new Date(job.expiresAt).getTime();
  return !Number.isFinite(expiresAt) || expiresAt <= now.getTime();
}

function safeLog(logger, code) {
  try {
    logger?.error?.("[recovery-worker] recovery mail job failed", { code });
  } catch {
    // Logging must not interrupt queue processing.
  }
}

export function createPasswordResetMailWorker({
  repo,
  sendPasswordResetCode,
  decryptPayload,
  key,
  clock = () => new Date(),
  logger = console,
}) {
  let interval = null;
  let pollPromise = null;

  async function processJob(job) {
    let leaseUntil = job.leaseUntil;
    const now = clock();
    if (job.usedAt) {
      await repo.finishPasswordResetMail(job.id, {
        leaseUntil,
        status: "cancelled",
        errorCode: null,
      });
      return;
    }
    if (isExpired(job, now)) {
      await repo.finishPasswordResetMail(job.id, {
        leaseUntil,
        status: "expired",
        errorCode: null,
      });
      return;
    }

    let resetStatus;
    try {
      resetStatus = await repo.getPasswordResetMailEligibility(job.passwordResetId);
    } catch {
      safeLog(logger, "reset_check_failed");
      return;
    }
    if (resetStatus !== "valid") {
      await repo.finishPasswordResetMail(job.id, {
        leaseUntil,
        status: resetStatus === "used" ? "cancelled" : "expired",
        errorCode: null,
      });
      return;
    }

    let payload;
    try {
      payload = await decryptPayload({
        ciphertext: job.ciphertext,
        nonce: job.nonce,
        tag: job.tag,
      }, key);
    } catch {
      await repo.finishPasswordResetMail(job.id, {
        leaseUntil,
        status: "failed",
        errorCode: "payload_invalid",
      });
      safeLog(logger, "payload_invalid");
      return;
    }

    let leaseLost = false;
    let renewalPromise = Promise.resolve();
    let renewalRunning = false;
    const renewInterval = setInterval(() => {
      if (renewalRunning || leaseLost) return;
      renewalRunning = true;
      renewalPromise = repo
        .renewPasswordResetMailLease(job.id, leaseUntil, LEASE_MS)
        .then((renewedLease) => {
          if (!renewedLease) {
            leaseLost = true;
            return;
          }
          leaseUntil = renewedLease;
        })
        .catch(() => {
          leaseLost = true;
        })
        .finally(() => {
          renewalRunning = false;
        });
    }, LEASE_RENEW_INTERVAL_MS);

    let sendError = null;
    try {
      await sendPasswordResetCode(payload);
    } catch {
      sendError = true;
    } finally {
      clearInterval(renewInterval);
      await renewalPromise;
    }

    if (leaseLost) return;

    if (!sendError) {
      if (isExpired(job, clock())) {
        await repo.finishPasswordResetMail(job.id, {
          leaseUntil,
          status: "expired",
          errorCode: null,
        });
        return;
      }
      await repo.markPasswordResetMailSent(job.id, leaseUntil);
      return;
    }

    safeLog(logger, "provider_failure");
    if (job.attempts >= MAX_ATTEMPTS) {
      await repo.finishPasswordResetMail(job.id, {
        leaseUntil,
        status: "failed",
        errorCode: "provider_failure",
      });
      return;
    }

    const backoff = RETRY_BACKOFF_MS[Math.max(0, job.attempts - 1)];
    const nextAttemptAt = new Date(clock().getTime() + backoff);
    if (nextAttemptAt.getTime() >= new Date(job.expiresAt).getTime()) {
      await repo.finishPasswordResetMail(job.id, {
        leaseUntil,
        status: "expired",
        errorCode: "provider_failure",
      });
      return;
    }
    await repo.retryPasswordResetMail(job.id, {
      leaseUntil,
      nextAttemptAt: nextAttemptAt.toISOString(),
      errorCode: "provider_failure",
    });
  }

  async function poll() {
    if (pollPromise) return pollPromise;
    pollPromise = (async () => {
      const jobs = await repo.claimPasswordResetMailJobs({
        limit: BATCH_SIZE,
        leaseMs: LEASE_MS,
      });
      await Promise.all(jobs.map(processJob));
    })();
    try {
      await pollPromise;
    } finally {
      pollPromise = null;
    }
  }

  async function start() {
    if (interval) return;
    interval = setInterval(() => {
      poll().catch(() => safeLog(logger, "poll_failed"));
    }, POLL_INTERVAL_MS);
    try {
      await poll();
    } catch (error) {
      stop();
      throw error;
    }
  }

  function stop() {
    if (interval) clearInterval(interval);
    interval = null;
  }

  return { start, stop };
}
