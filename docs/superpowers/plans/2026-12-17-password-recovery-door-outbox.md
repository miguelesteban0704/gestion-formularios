# Password Recovery Door Outbox Implementation Plan

> **For agentic workers:** Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scope password recovery to the canonical access URL and acknowledge requests quickly through a durable, encrypted PostgreSQL mail outbox.

**Architecture:** The frontend supplies the current door context; the backend resolves it and only queues recovery for a matching account. A transactional outbox stores the reset hash and AES-256-GCM-encrypted mail payload atomically; a database-leased worker retries delivery asynchronously and removes sensitive payloads when finished.

**Tech Stack:** Node.js ESM, Express, PostgreSQL/`pg`, React, Axios, Vite, `node:test`, AES-256-GCM from `node:crypto`.

**Spec:** [../specs/2026-12-17-password-recovery-door-outbox-design.md](../specs/2026-12-17-password-recovery-door-outbox-design.md)

## Global Constraints

- Never trust a client-supplied role; resolve an active URL from `slug` and validated `ctx`.
- A door recovery match requires the exact canonical `access_url_id`, role, entity, and a local password.
- In production, eligible and ineligible addresses receive identical status and response body; never return a distinct wrong-role message.
- Queue the password reset and encrypted mail payload in one PostgreSQL transaction; do not wait for the mail provider in the HTTP request.
- Use `RECOVERY_OUTBOX_ENCRYPTION_KEY`, Base64 encoding exactly 32 random bytes; never commit or log the value.
- A missing or invalid recovery key must not prevent the backend from serving authentication; disable the mail worker and reject every recovery request uniformly with `503 recovery_queue_unavailable` before account lookup.
- Poll every 1 second; claim at most 10 jobs per pass; use `FOR UPDATE SKIP LOCKED`, a 2-minute lease renewed every 30 seconds, and at most five job attempts with 2/4/8/16-second backoff before expiry.
- Do not add a queue dependency or send live email during tests.
- Do not connect to the application database; DB integration tests must use an explicit loopback `_test` database distinct from `DATABASE_URL`.
- The user requested no commits; leave all implementation and documentation changes uncommitted.

## Review Focus

- **Shared canonical `form_creator` URL:** two accounts attached to the same entity/role URL must both be eligible; pin in Task 3.
- **Wrong role/entity or stale `access_url_id`:** no reset row, outbox row, audit-as-eligible, or provider call; same production response as an unknown email; pin in Task 3.
- **Unscoped super_admin portal:** no door request can fall back to global lookup, and a no-slug request cannot recover a manager account; pin in Task 3.
- **Worker crash, concurrent instances, and expiry:** no simultaneous claim, expired/used codes are not sent, and a crashed lease can be reclaimed; pin in Tasks 2 and 4.
- **Key misconfiguration or ciphertext tampering:** report a missing/invalid key, keep authentication available, disable recovery uniformly before account lookup, and never send or log plaintext; pin in Tasks 1 and 4.

---

### Task 1: Recovery Outbox Encryption

**Files:**
- Create: `backend/utils/recoveryOutboxCrypto.js`
- Test: `backend/qa/recovery-outbox-crypto.test.js`
- Modify: `backend/config/env.js`
- Modify: `backend/.env.example`

**Interfaces:**
- Produces `decodeRecoveryOutboxKey(raw): Buffer`, `encryptRecoveryMailPayload(payload, key): { ciphertext, nonce, tag }`, and `decryptRecoveryMailPayload(envelope, key): object`.
- The key decoder accepts only valid Base64 representing exactly 32 bytes. AES-GCM uses a fresh 12-byte nonce per payload; authentication failures throw.

- [ ] **Step 1: Write failing crypto tests**

In `backend/qa/recovery-outbox-crypto.test.js`, cover successful round-trip for `{ to, code, ttlMinutes, language }`, different nonces for repeated encryption, rejection of modified ciphertext/tag, and rejection of missing, malformed, or wrong-length keys.

- [ ] **Step 2: Run the tests and verify they fail**

Run from `backend`: `node --test qa/recovery-outbox-crypto.test.js`  
Expected: FAIL because the crypto module and exports do not exist.

- [ ] **Step 3: Implement the crypto utility and environment field**

Add pure key decoding and AES-256-GCM helpers in `recoveryOutboxCrypto.js`. Read `RECOVERY_OUTBOX_ENCRYPTION_KEY` into `env.recoveryOutboxEncryptionKey`; document the required Base64 32-byte value in `.env.example` with an empty placeholder and a warning never to commit a real key.

- [ ] **Step 4: Run the tests and verify they pass**

Run from `backend`: `node --test qa/recovery-outbox-crypto.test.js`  
Expected: PASS, including authentication failure for tampered payloads.

---

### Task 2: Transactional Password Reset Outbox

**Files:**
- Create: `backend/utils/passwordResetToken.js`
- Create: `backend/repositories/passwordResetMailOutbox.repo.js`
- Test: `backend/qa/password-reset-mail-outbox-db.test.js`
- Modify: `backend/config/db.js`
- Modify: `backend/repositories/user.repo.js`

**Interfaces:**
- Produces `hashPasswordResetToken(token): string` shared by reset creation and lookup.
- Produces `enqueuePasswordResetMail({ userId, code, to, ttlMinutes, language, key }): Promise<{ passwordResetId, expiresAt }>`; it inserts the password reset and encrypted outbox payload in one `withTransaction`.
- Produces `claimPasswordResetMailJobs({ limit, leaseMs }): Promise<Job[]>`; each job includes its exact database `leaseUntil`, used as a fencing token by `renewPasswordResetMailLease(id, leaseUntil, leaseMs): Promise<string | null>`, `markPasswordResetMailSent(id, leaseUntil)`, `retryPasswordResetMail(id, { leaseUntil, nextAttemptAt, errorCode })`, and `finishPasswordResetMail(id, { leaseUntil, status, errorCode })`. State changes compare the supplied token with the current row token; only renewal additionally requires the lease to remain unexpired.
- The new table is `password_reset_mail_outbox`, linked uniquely to `password_resets`; it stores ciphertext/nonce/tag, state, attempts, scheduling/lease/expiry timestamps, safe error code, and timestamps. It never stores email or code in clear text.

- [ ] **Step 1: Write failing transactional repository tests**

In `backend/qa/password-reset-mail-outbox-db.test.js`, require `PASSWORD_RESET_OUTBOX_TEST_DATABASE_URL` to use a loopback host, a database name ending in `_test`, and a database distinct from `DATABASE_URL`. In a disposable schema, assert reset+outbox commit together, outbox insert failure rolls back the reset, the claim excludes expired or already-used resets, a concurrent claimant skips a locked row, a claimed worker can finalize after its lease expires if no one reclaimed it, and an old lease token cannot mutate a job after another worker reclaims it.

- [ ] **Step 2: Run the integration tests and verify the safety gate**

Run from `backend`: `node --test qa/password-reset-mail-outbox-db.test.js`  
Expected: with no explicit safe test URL, the test reports that the dedicated loopback `_test` database is required and does not connect; with a safe URL, the assertions initially fail because the schema/repository do not exist. Never substitute `DATABASE_URL`.

- [ ] **Step 3: Implement token hashing and idempotent outbox schema**

Move the SHA-256 token hashing into `passwordResetToken.js` and make existing reset lookup use that helper. In the existing schema bootstrap in `config/db.js`, create the outbox table and claim index idempotently; include the state check constraint and a unique FK to `password_resets`.

- [ ] **Step 4: Implement atomic enqueue and worker repository methods**

Use `withTransaction` for the reset row and encrypted outbox row. Make claims short transactions using `FOR UPDATE SKIP LOCKED`, a lease, and a join that refuses used or expired resets. Return the exact lease timestamp as a fencing token; require it for every state mutation so a stale worker cannot change a job after a newer claim. Renewal returns the replacement token and is rejected after expiry. Send no mail from repository functions. Clear ciphertext on sent, cancelled, expired, or terminal failure states.

- [ ] **Step 5: Run the safe isolated integration tests**

Run from `backend`: `$env:PASSWORD_RESET_OUTBOX_TEST_DATABASE_URL='<loopback database ending in _test>'; node --test qa/password-reset-mail-outbox-db.test.js`  
Expected: PASS. The test must create and remove only its disposable schema and must compare the test URL with `DATABASE_URL`.

---

### Task 3: Door Scope and Recovery API

**Files:**
- Create: `backend/services/passwordRecovery.service.js`
- Test: `backend/qa/password-recovery-scope.test.js`
- Modify: `backend/repositories/user.repo.js`
- Modify: `backend/controllers/localAuth.controller.js`
- Modify: `backend/utils/ApiError.js`
- Modify: `backend/utils/recoveryPolicy.js`
- Modify: `backend/qa/recovery-code-logging.test.js`
- Modify: `backend/qa/mail-logs-not-exposed.test.js`

**Interfaces:**
- Repository lookups return a password-bearing user only for exact email + canonical URL ID + expected role/entity, or for the super_admin portal’s restricted account rule.
- `createPasswordRecoveryService({ resolveActiveAccessUrl, findAccessRecoveryUser, findSuperAdminRecoveryUser, enqueuePasswordResetMail, generateRecoveryCode, auditRecoveryRequest })`; its `requestPasswordRecovery({ email, slug, ctx, req })` returns `{ queued, code?, userId? }`.
- `localForgot` accepts email and optional `slug`/`ctx`; `ctx` without `slug` is invalid. No role supplied by the browser is accepted.
- A no-slug request is restricted to `super_admin`, matching `SUPER_ADMIN_EMAIL` when configured; a role-less legacy account is eligible only when its email exactly matches that configured value.

- [ ] **Step 1: Write failing scope/service tests**

In `backend/qa/password-recovery-scope.test.js`, use the named injected dependencies to assert: exact-door match queues once; a second creator on the same canonical URL is accepted; another role/entity, missing URL assignment, no local password, and unknown email do not enqueue or audit as eligible; no-slug manager requests do not enqueue; eligible and ineligible production results map to the same public response; malformed `ctx`/`slug` combinations do not fall back to global lookup.

- [ ] **Step 2: Run the tests and verify they fail**

Run from `backend`: `node --test qa/password-recovery-scope.test.js`  
Expected: FAIL because the recovery service and scoped repository methods do not exist.

- [ ] **Step 3: Implement exact user lookups and recovery service**

Add parameterized email/URL/role/entity queries; do not use `findUserWithSecret(email)` as a door fallback. Implement the injected service so only eligible users receive a generated code and `enqueuePasswordResetMail` call. Keep audit best-effort through the existing `auditNow` behavior.

- [ ] **Step 4: Wire `localForgot` to the scoped service**

Parse optional `slug`/`ctx`, resolve active access URLs server-side, restrict no-slug requests to super_admin, and always return the same generic production status/body for eligible vs. ineligible addresses. Return the existing development-only code aid with `queued` rather than `mailed`; never return provider data in production. Map queue/key failures to `recovery_queue_unavailable` without exposing account details. Test the public response at the controller boundary, not by comparing internal service results.

- [ ] **Step 5: Add the explicit service-unavailable error**

Add `ApiError.serviceUnavailable(message, details)` with HTTP 503 and use `details.code === "recovery_queue_unavailable"` for queue/key failures. Do not include email, role, code, or provider response in the error.

- [ ] **Step 6: Update recovery error policy and privacy tests**

Keep production recovery responses free of code/provider state. Remove email, recovery-code, and raw provider-response logging from recovery; retain only safe transport error codes and the development-only response code. Update the mail-log regression to ensure no provider diagnostics are returned by HTTP.

- [ ] **Step 7: Run backend scope and recovery policy tests**

Run from `backend`: `node --test qa/password-recovery-scope.test.js qa/recovery-code-logging.test.js qa/mail-logs-not-exposed.test.js`  
Expected: PASS with no SMTP/APIMailer calls.

---

### Task 4: Durable Mail Worker

**Files:**
- Create: `backend/services/passwordResetMailWorker.service.js`
- Test: `backend/qa/password-reset-mail-worker.test.js`
- Modify: `backend/services/mail.service.js`
- Modify: `backend/server.js`

**Interfaces:**
- `createPasswordResetMailWorker({ repo, sendPasswordResetCode, decryptPayload, key, clock, logger })` returns `start()` and `stop()` methods; tests inject all side effects.
- The worker passes each claimed job's `leaseUntil` token to renew/send/retry/finalize repository operations and replaces it with the token returned by a successful renewal.
- Production polling uses a 1-second interval, batch size 10, 120-second leases renewed every 30 seconds, maximum five job attempts with 2/4/8/16-second backoff, and stops retrying at reset expiry.

- [ ] **Step 1: Write failing worker tests**

In `backend/qa/password-reset-mail-worker.test.js`, cover successful send and payload wipe; provider failure retry schedule; no send for expired/used reset; reclaimed expired lease; stale worker completion is rejected after reclaim; concurrent claim behavior delegated to Task 2 DB coverage; maximum attempts; a deferred sender keeps the job processing until completion; and worker stop clearing its poll interval.

- [ ] **Step 2: Run the tests and verify they fail**

Run from `backend`: `node --test qa/password-reset-mail-worker.test.js`  
Expected: FAIL because the worker module does not exist.

- [ ] **Step 3: Implement the worker with injected dependencies**

Claim each job in a brief transaction, decrypt only after claim, check reset validity, send outside database locks, renew the lease while a send is active, and update state/backoff using safe error codes. Carry the returned exact lease timestamp as a fencing token on every state mutation; after renewal, replace it with the returned token. Clear encrypted payload on terminal states. Never log email, code, ciphertext, or raw provider response.

- [ ] **Step 4: Redact recovery mail logging**

Ensure `sendPasswordResetCode` does not log its recipient or raw provider response. Preserve existing logging behavior for unrelated mail types unless their call site requires the same redaction.

- [ ] **Step 5: Start and stop worker with backend lifecycle**

Validate the dedicated encryption key before enabling the worker; a missing/invalid key must not prevent listening or authentication, and all recovery requests return the same 503 before account lookup. Start the worker after database schema/bootstrap readiness when the key is valid. Stop polling on SIGTERM/SIGINT and let the database lease recover interrupted in-flight work.

- [ ] **Step 6: Run worker and mail tests**

Run from `backend`: `node --test qa/password-reset-mail-worker.test.js qa/recovery-code-logging.test.js qa/mail-logs-not-exposed.test.js`  
Expected: PASS; fake provider only, no live email.

---

### Task 5: Access Modal, API Context, and Localized Status

**Files:**
- Test: `frontend/AIFormBuilder/qa/recovery-door-scope.test.js`
- Modify: `frontend/AIFormBuilder/src/pages/AccessLogin.jsx`
- Modify: `frontend/AIFormBuilder/src/components/auth/RecoveryModal.jsx`
- Modify: `frontend/AIFormBuilder/src/services/index.js`
- Modify: `frontend/AIFormBuilder/src/lib/connectivity.js`
- Modify: `frontend/AIFormBuilder/src/pages/LocalLogin.jsx`
- Modify: `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx`
- Preserve: `frontend/AIFormBuilder/qa/recovery-modal-input-regression.test.js`

**Interfaces:**
- `RecoveryModal` receives `accessDoor={{ slug, ctx }}`; `AccessLogin` passes its current values.
- `localAuthApi.forgot(email, door = {})` posts `{ email, ...door }`; `LocalLogin` continues calling it without a door and is server-scoped to super_admin.
- The connectivity guard supports browser-online checking without probing `/health`; only `RecoveryModal` uses this mode. The normal POST remains the definitive API/network check.

- [ ] **Step 1: Write failing frontend tests**

In `qa/recovery-door-scope.test.js`, assert AccessLogin passes the slug/context, the service sends them in the POST, RecoveryModal skips the HTTP health probe while retaining offline/error handling, the modal advances only after the neutral acknowledgement and stays on the email step for transport/503 errors, and both locales use neutral “request received / instructions may arrive” copy plus a localized `recovery_queue_unavailable` error. Assert the existing input regression remains intact.

- [ ] **Step 2: Run the tests and verify they fail**

Run from `frontend/AIFormBuilder`: `node --test qa/recovery-door-scope.test.js`  
Expected: FAIL because door context, probe-free guard mode, and queued-status translations do not exist.

- [ ] **Step 3: Pass the door context through the existing API**

Pass `slug`/`ctx` from AccessLogin into RecoveryModal and `localAuthApi.forgot`; do not derive identity or role from the email or client-supplied role.

- [ ] **Step 4: Remove only the redundant health request**

Extend the connectivity guard with an option that checks `navigator.onLine` without issuing `/health`; use it only in RecoveryModal. Keep the existing behavior for other callers and surface POST failures without advancing to the code step.

- [ ] **Step 5: Localize queued acknowledgement and service errors**

Replace “sent” copy in the shared recovery confirmation with a neutral received/queued message in English and Spanish. Map `details.code === "recovery_queue_unavailable"` to a LanguageContext string in both recovery surfaces; do not show role-membership errors.

- [ ] **Step 6: Run focused frontend tests**

Run from `frontend/AIFormBuilder`: `node --test qa/recovery-door-scope.test.js qa/recovery-modal-input-regression.test.js`  
Expected: PASS; no health GET and no email/provider calls.

---

### Task 6: Documentation and Final Verification

**Files:**
- Modify: `frontend/AIFormBuilder/AGENTS.md`
- Verify: focused backend/frontend files from Tasks 1–5

**Interfaces:**
- Documentation records exact URL scoping, neutral response, encrypted outbox, secret setup/rotation, retry/expiry behavior, and the fact that provider delivery time is not guaranteed.

- [ ] **Step 1: Add the operational changelog**

Document the feature in `frontend/AIFormBuilder/AGENTS.md`, including the required `RECOVERY_OUTBOX_ENCRYPTION_KEY`, backend restart, no live rollout, and no promise about external delivery latency.

- [ ] **Step 2: Run focused backend verification**

Run from `backend`: `node --test qa/password-recovery-scope.test.js qa/recovery-outbox-crypto.test.js qa/password-reset-mail-worker.test.js qa/recovery-code-logging.test.js qa/mail-logs-not-exposed.test.js` and `npm run test:mail`.  
Expected: PASS; any DB-specific test is run separately against the explicit isolated `_test` database.

- [ ] **Step 3: Run frontend type, lint, and build gates**

Run from `frontend/AIFormBuilder`: `node --test qa/recovery-door-scope.test.js qa/recovery-modal-input-regression.test.js`, `npm run typecheck`, `npm run lint`, and `npm run build`.  
Expected: all focused tests pass, typecheck/build exit 0, and no new lint errors in changed files.

- [ ] **Step 4: Check the final diff and safety boundaries**

Verify only intended files changed, no `.env` or secret values are staged/modified, no production database/provider was contacted, unknown/wrong-door addresses create no reset/outbox row, and no production response or log contains the code or email.

