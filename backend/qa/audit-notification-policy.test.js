import assert from "node:assert/strict";
import test from "node:test";

test("only confirmed entity-admin data mutations across forms, users, and access URLs are eligible", async () => {
  const policyModule = await import("../utils/auditNotificationPolicy.js").catch(() => null);
  assert.equal(typeof policyModule?.shouldNotifyEntityAdminAction, "function", "policy must be available");
  const { shouldNotifyEntityAdminAction } = policyModule;

  for (const action of [
    "form.create",
    "form.create_from_template",
    "form.update",
    "form.visibility.changed",
    "form.publish",
    "form.duplicate",
    "form.delete",
    "form.logo.update",
    "form.logo.delete",
    "user.create",
    "user.update",
    "user.delete",
    "access_url.create",
    "access_url.toggle",
    "access_url.regenerate",
  ]) {
    assert.equal(shouldNotifyEntityAdminAction("entity_admin", action), true, action);
  }
  for (const role of ["super_admin", "form_creator", null]) {
    assert.equal(shouldNotifyEntityAdminAction(role, "form.update"), false, String(role));
  }
  for (const action of [
    "auth.local.login",
    "auth.local.failed",
    "session.revoked",
    "session.concurrent_evicted",
    "user.create.email_sent",
    "user.create.email_failed",
    "user.welcome.resend",
    "unlisted.action",
  ]) {
    assert.equal(shouldNotifyEntityAdminAction("entity_admin", action), false, action);
  }
});
