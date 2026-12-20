import assert from "node:assert/strict";
import test from "node:test";

import { createPasswordResetMailWorker } from "../services/passwordResetMailWorker.service.js";

const LEASE_A = "2026-12-17 18:00:00.123456+00";
const LEASE_B = "2026-12-17 18:00:30.654321+00";

function createHarness({ jobs = [], sender, now = () => new Date("2026-12-17T18:00:00.000Z") } = {}) {
  const calls = [];
  let claimed = false;
  const repo = {
    async claimPasswordResetMailJobs({ limit, leaseMs }) {
      calls.push(["claim", limit, leaseMs]);
      if (claimed) return [];
      claimed = true;
      return jobs;
    },
    async renewPasswordResetMailLease(id, leaseUntil, leaseMs) {
      calls.push(["renew", id, leaseUntil, leaseMs]);
      return LEASE_B;
    },
    async markPasswordResetMailSent(id, leaseUntil) {
      calls.push(["sent", id, leaseUntil]);
      return true;
    },
    async getPasswordResetMailEligibility() { return "valid"; },
    async retryPasswordResetMail(id, input) {
      calls.push(["retry", id, input]);
      return true;
    },
    async finishPasswordResetMail(id, input) {
      calls.push(["finish", id, input]);
      return true;
    },
  };
  const worker = createPasswordResetMailWorker({
    repo,
    sendPasswordResetCode: sender || (async () => ({ messageId: "ok" })),
    decryptPayload: (job) => ({
      to: "hidden@example.com",
      code: "123456",
      ttlMinutes: 60,
      language: "es",
    }),
    key: Buffer.alloc(32, 7),
    clock: now,
    logger: { error() { calls.push(["logger"]); } },
  });
  return { worker, calls };
}

test("successful send is fenced and payload wipe is delegated to sent state", async () => {
  const { worker, calls } = createHarness({
    jobs: [{
      id: "job-1",
      passwordResetId: "reset-1",
      ciphertext: "cipher",
      nonce: "nonce",
      tag: "tag",
      attempts: 1,
      leaseUntil: LEASE_A,
      expiresAt: "2026-12-17T19:00:00.000Z",
    }],
  });

  await worker.start();
  assert.deepEqual(calls.find((call) => call[0] === "sent"), ["sent", "job-1", LEASE_A]);
  worker.stop();
});

test("provider failure schedules the fenced backoff and safe error code", async () => {
  const { worker, calls } = createHarness({
    jobs: [{
      id: "job-1",
      ciphertext: "cipher",
      nonce: "nonce",
      tag: "tag",
      attempts: 1,
      leaseUntil: LEASE_A,
      expiresAt: "2026-12-17T19:00:00.000Z",
    }],
    sender: async () => { throw new Error("raw-provider-response-and-email@example.com"); },
  });

  await worker.start();
  const retry = calls.find((call) => call[0] === "retry");
  assert.ok(retry);
  assert.equal(retry[1], "job-1");
  assert.equal(retry[2].leaseUntil, LEASE_A);
  assert.equal(retry[2].errorCode, "provider_failure");
  assert.equal(retry[2].nextAttemptAt, "2026-12-17T18:00:02.000Z");
  assert.equal(calls.some((call) => call.join(" ").includes("raw-provider")), false);
  worker.stop();
});

test("expired or used resets are finalized without decrypting or sending", async () => {
  let decryptCalls = 0;
  let sendCalls = 0;
  const calls = [];
  const repo = {
    async claimPasswordResetMailJobs() {
      return [
        { id: "expired", ciphertext: "c", nonce: "n", tag: "t", attempts: 1, leaseUntil: LEASE_A, expiresAt: "2026-12-17T17:00:00.000Z" },
        { id: "used", ciphertext: "c", nonce: "n", tag: "t", attempts: 1, leaseUntil: LEASE_A, expiresAt: "2026-12-17T19:00:00.000Z", usedAt: "2026-12-17T17:30:00.000Z" },
      ];
    },
    async finishPasswordResetMail(id, input) { calls.push(["finish", id, input]); return true; },
    async getPasswordResetMailEligibility(id) { return id === "used" ? "used" : "valid"; },
  };
  const worker = createPasswordResetMailWorker({
    repo,
    sendPasswordResetCode: async () => { sendCalls += 1; },
    decryptPayload: () => { decryptCalls += 1; return {}; },
    key: Buffer.alloc(32, 7),
    clock: () => new Date("2026-12-17T18:00:00.000Z"),
    logger: { error() {} },
  });

  await worker.start();
  assert.equal(decryptCalls, 0);
  assert.equal(sendCalls, 0);
  assert.deepEqual(calls.map((call) => [call[1], call[2].status]), [
    ["expired", "expired"],
    ["used", "cancelled"],
  ]);
  worker.stop();
});

test("a reset consumed after claiming is checked before decrypting or sending", async () => {
  let decryptCalls = 0;
  let sendCalls = 0;
  let finalized;
  const repo = {
    async claimPasswordResetMailJobs() {
      return [{
        id: "job-used-after-claim",
        passwordResetId: "reset-used",
        ciphertext: "c",
        nonce: "n",
        tag: "t",
        attempts: 1,
        leaseUntil: LEASE_A,
        expiresAt: "2026-12-17T19:00:00.000Z",
      }];
    },
    async getPasswordResetMailEligibility() { return "used"; },
    async finishPasswordResetMail(id, input) { finalized = { id, ...input }; return true; },
  };
  const worker = createPasswordResetMailWorker({
    repo,
    sendPasswordResetCode: async () => { sendCalls += 1; },
    decryptPayload: () => { decryptCalls += 1; return {}; },
    key: Buffer.alloc(32, 7),
    clock: () => new Date("2026-12-17T18:00:00.000Z"),
    logger: { error() {} },
  });

  await worker.start();
  assert.equal(decryptCalls, 0);
  assert.equal(sendCalls, 0);
  assert.equal(finalized.id, "job-used-after-claim");
  assert.equal(finalized.status, "cancelled");
  worker.stop();
});

test("maximum provider failures finish the job without another retry", async () => {
  const calls = [];
  const repo = {
    async claimPasswordResetMailJobs() {
      return [{ id: "job-1", ciphertext: "c", nonce: "n", tag: "t", attempts: 5, leaseUntil: LEASE_A, expiresAt: "2026-12-17T19:00:00.000Z" }];
    },
    async renewPasswordResetMailLease() { return LEASE_B; },
    async markPasswordResetMailSent() { return false; },
    async getPasswordResetMailEligibility() { return "valid"; },
    async retryPasswordResetMail() { calls.push(["retry"]); return true; },
    async finishPasswordResetMail(id, input) { calls.push(["finish", id, input]); return true; },
  };
  const worker = createPasswordResetMailWorker({
    repo,
    sendPasswordResetCode: async () => { throw new Error("provider failure"); },
    decryptPayload: () => ({ to: "a@example.com", code: "123456", ttlMinutes: 60, language: "es" }),
    key: Buffer.alloc(32, 7),
    clock: () => new Date("2026-12-17T18:00:00.000Z"),
    logger: { error() {} },
  });

  await worker.start();
  assert.equal(calls.some((call) => call[0] === "retry"), false);
  assert.equal(calls[0][0], "finish");
  assert.equal(calls[0][2].status, "failed");
  assert.equal(calls[0][2].errorCode, "provider_failure");
  worker.stop();
});

test("a deferred sender keeps the job processing until completion", async () => {
  let resolveSender;
  let sendCalls = 0;
  const calls = [];
  const repo = {
    async claimPasswordResetMailJobs() {
      return [{ id: "job-1", ciphertext: "c", nonce: "n", tag: "t", attempts: 1, leaseUntil: LEASE_A, expiresAt: "2026-12-17T19:00:00.000Z" }];
    },
    async renewPasswordResetMailLease() { return LEASE_B; },
    async markPasswordResetMailSent(id, leaseUntil) { calls.push(["sent", id, leaseUntil]); return true; },
    async getPasswordResetMailEligibility() { return "valid"; },
  };
  const worker = createPasswordResetMailWorker({
    repo,
    sendPasswordResetCode: () => {
      sendCalls += 1;
      return new Promise((resolve) => { resolveSender = resolve; });
    },
    decryptPayload: () => ({ to: "a@example.com", code: "123456", ttlMinutes: 60, language: "es" }),
    key: Buffer.alloc(32, 7),
    clock: () => new Date("2026-12-17T18:00:00.000Z"),
    logger: { error() {} },
  });

  let started = false;
  const startPromise = worker.start().then(() => { started = true; });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(sendCalls, 1);
  assert.equal(started, false);
  resolveSender({ messageId: "ok" });
  await startPromise;
  assert.equal(calls[0][0], "sent");
  worker.stop();
});

test("stale completion after reclaim is rejected by the repository and stop clears polling", async () => {
  let reclaim = false;
  let markCalls = 0;
  const repo = {
    async claimPasswordResetMailJobs() {
      return [{
        id: "job-1",
        ciphertext: "c",
        nonce: "n",
        tag: "t",
        attempts: 1,
        leaseUntil: reclaim ? LEASE_B : LEASE_A,
        expiresAt: "2026-12-17T19:00:00.000Z",
      }];
    },
    async renewPasswordResetMailLease() { return null; },
    async markPasswordResetMailSent(id, leaseUntil) {
      markCalls += 1;
      return leaseUntil === LEASE_A && !reclaim;
    },
    async getPasswordResetMailEligibility() { return "valid"; },
  };
  const worker = createPasswordResetMailWorker({
    repo,
    sendPasswordResetCode: async () => { reclaim = true; },
    decryptPayload: () => ({ to: "a@example.com", code: "123456", ttlMinutes: 60, language: "es" }),
    key: Buffer.alloc(32, 7),
    clock: () => new Date("2026-12-17T18:00:00.000Z"),
    logger: { error() {} },
  });

  await worker.start();
  assert.equal(markCalls, 1);
  worker.stop();
  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.equal(markCalls, 1);
});
