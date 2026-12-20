import assert from "node:assert/strict";
import test from "node:test";
import { recoveryCodeLogMessage, recoveryResponseData } from "../utils/recoveryPolicy.js";
import { activationUrlFor } from "../services/welcome.service.js";

test("recovery email addresses and codes are never written to logs", () => {
  assert.equal(
    recoveryCodeLogMessage({ nodeEnv: "production", email: "person@example.com", code: "123456" }),
    null,
  );
  assert.equal(
    recoveryCodeLogMessage({ nodeEnv: "development", email: "person@example.com", code: "123456" }),
    null,
  );
});

test("recovery response omits code in production and reports queue state in development", () => {
  assert.deepEqual(recoveryResponseData({ nodeEnv: "production", code: "123456", queued: true }), {});
  assert.deepEqual(recoveryResponseData({ nodeEnv: "development", code: "123456", queued: true }), {
    code: "123456",
    queued: true,
  });
  assert.deepEqual(recoveryResponseData({ nodeEnv: "development", queued: false }), { queued: false });
});

test("activation links use the canonical frontend base URL", () => {
  assert.equal(
    activationUrlFor("https://gestion-formularios.onrender.com", "test-token"),
    "https://gestion-formularios.onrender.com/activar?token=test-token",
  );
});
