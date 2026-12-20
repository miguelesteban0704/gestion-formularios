import assert from "node:assert/strict";
import test from "node:test";
import { createConfiguredPasswordResetMailWorker } from "../services/passwordResetMailRuntime.service.js";

test("a missing or invalid recovery key disables only the mail worker", () => {
  const errors = [];
  const logger = { error: (...args) => errors.push(args) };

  for (const encryptionKey of [null, "not-a-base64-key"]) {
    assert.equal(
      createConfiguredPasswordResetMailWorker({
        encryptionKey,
        logger,
        repo: {},
        sendPasswordResetCode: async () => {},
        decryptPayload: () => {},
      }),
      null,
    );
  }

  assert.equal(errors.length, 2);
  assert.ok(errors.every(([message]) => /RECOVERY_OUTBOX_ENCRYPTION_KEY/.test(message)));
});

test("a valid recovery key keeps the real mail worker enabled", async () => {
  let claims = 0;
  const worker = createConfiguredPasswordResetMailWorker({
    encryptionKey: Buffer.alloc(32, 7).toString("base64"),
    logger: { error() {} },
    repo: {
      async claimPasswordResetMailJobs() {
        claims += 1;
        return [];
      },
    },
    sendPasswordResetCode: async () => {},
    decryptPayload: () => {},
  });

  assert.ok(worker);
  await worker.start();
  worker.stop();
  assert.equal(claims, 1);
});
