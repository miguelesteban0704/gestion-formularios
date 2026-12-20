import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../utils/ApiError.js";
import { createPasswordRecoveryService } from "../services/passwordRecovery.service.js";
import { createLocalForgotController } from "../controllers/localAuth.controller.js";
import { createRecoveryUserLookups } from "../repositories/user.repo.js";

const accessUrl = {
  _id: "canonical-creator-url",
  slug: "creator-door",
  role: "form_creator",
  entityId: "entity-a",
};

function makeService(overrides = {}) {
  const calls = {
    resolve: [],
    accessLookup: [],
    superAdminLookup: [],
    enqueue: [],
    audit: [],
  };
  const dependencies = {
    resolveActiveAccessUrl: async (...args) => {
      calls.resolve.push(args);
      return accessUrl;
    },
    findAccessRecoveryUser: async (scope) => {
      calls.accessLookup.push(scope);
      return {
        _id: "creator-user",
        email: "person@example.com",
        passwordHash: "local-hash",
        accessUrlId: accessUrl._id,
        role: accessUrl.role,
        entityId: accessUrl.entityId,
      };
    },
    findSuperAdminRecoveryUser: async (scope) => {
      calls.superAdminLookup.push(scope);
      return null;
    },
    enqueuePasswordResetMail: async (job) => {
      calls.enqueue.push(job);
      return { passwordResetId: "reset-1", expiresAt: "2026-12-17T15:00:00.000Z" };
    },
    generateRecoveryCode: () => "123456",
    auditRecoveryRequest: async (event) => calls.audit.push(event),
    ...overrides,
  };
  return { service: createPasswordRecoveryService(dependencies), calls };
}

test("exact active door queues the recovery code and audits only the eligible account", async () => {
  const { service, calls } = makeService();
  const result = await service.requestPasswordRecovery({
    email: "person@example.com",
    slug: "creator-door",
    ctx: "signed-door-context",
    req: { id: "request" },
  });

  assert.deepEqual(result, { queued: true, code: "123456", userId: "creator-user" });
  assert.deepEqual(calls.resolve, [["creator-door", "signed-door-context"]]);
  assert.deepEqual(calls.accessLookup, [{
    email: "person@example.com",
    accessUrlId: "canonical-creator-url",
    role: "form_creator",
    entityId: "entity-a",
  }]);
  assert.equal(calls.enqueue.length, 1);
  assert.equal(calls.audit.length, 1);
  assert.equal(calls.audit[0].req.id, "request");
  assert.equal(calls.audit[0].user._id, "creator-user");
});

test("another form creator assigned to the same canonical door is eligible", async () => {
  const { service, calls } = makeService({
    findAccessRecoveryUser: async (scope) => {
      calls.accessLookup.push(scope);
      return {
        _id: "second-creator",
        email: "second@example.com",
        passwordHash: "local-hash",
        accessUrlId: accessUrl._id,
        role: accessUrl.role,
        entityId: accessUrl.entityId,
      };
    },
  });

  const result = await service.requestPasswordRecovery({
    email: "second@example.com",
    slug: accessUrl.slug,
  });

  assert.equal(result.queued, true);
  assert.equal(result.userId, "second-creator");
  assert.equal(calls.enqueue[0].userId, "second-creator");
});

test("wrong role, entity, door assignment, missing local password, and unknown email are ineligible", async (t) => {
  const ineligibleCases = [
    ["different role", { role: "entity_admin" }],
    ["different entity", { entityId: "entity-b" }],
    ["missing URL assignment", { accessUrlId: null }],
    ["no local password", { passwordHash: null }],
    ["inactive account", { isActive: false }],
    ["unknown email", null],
  ];

  for (const [label, user] of ineligibleCases) {
    await t.test(label, async () => {
      const { service, calls } = makeService({
        findAccessRecoveryUser: async (scope) => {
          calls.accessLookup.push(scope);
          return user;
        },
      });

      const result = await service.requestPasswordRecovery({
        email: "person@example.com",
        slug: accessUrl.slug,
      });

      assert.deepEqual(result, { queued: false });
      assert.equal(calls.enqueue.length, 0);
      assert.equal(calls.audit.length, 0);
    });
  }
});

test("a no-door request only looks up the restricted super-admin account", async () => {
  const { service, calls } = makeService();

  const result = await service.requestPasswordRecovery({ email: "manager@example.com" });

  assert.deepEqual(result, { queued: false });
  assert.deepEqual(calls.superAdminLookup, [{ email: "manager@example.com" }]);
  assert.equal(calls.accessLookup.length, 0);
  assert.equal(calls.enqueue.length, 0);
  assert.equal(calls.audit.length, 0);
});

test("configured super-admin email gates super-admin and role-less legacy recovery", async () => {
  const superAdmin = {
    _id: "super-user",
    email: "root@example.com",
    passwordHash: "local-hash",
    role: "super_admin",
  };
  const { service, calls } = makeService({
    superAdminEmail: "root@example.com",
    findSuperAdminRecoveryUser: async ({ email }) => ({
      ...superAdmin,
      email: email === "root@example.com" ? email : "different@example.com",
    }),
  });

  const allowed = await service.requestPasswordRecovery({ email: "root@example.com" });
  assert.equal(allowed.queued, true);
  assert.equal(calls.enqueue.length, 1);
  const denied = await service.requestPasswordRecovery({ email: "other@example.com" });
  assert.deepEqual(denied, { queued: false });
  assert.equal(calls.enqueue.length, 1);

  const legacyHarness = makeService({
    superAdminEmail: "root@example.com",
    findSuperAdminRecoveryUser: async () => ({
      _id: "legacy-root",
      email: "root@example.com",
      passwordHash: "local-hash",
      role: null,
    }),
  });
  const legacy = await legacyHarness.service.requestPasswordRecovery({ email: "root@example.com" });
  assert.equal(legacy.queued, true);
  assert.equal(legacyHarness.calls.enqueue.length, 1);
});

test("ctx without a door and invalid door context never fall back to global recovery", async () => {
  const { service, calls } = makeService({
    resolveActiveAccessUrl: async () => {
      throw new ApiError(401, "invalid door context");
    },
  });

  await assert.rejects(
    service.requestPasswordRecovery({ email: "person@example.com", ctx: "orphan-context" }),
    (error) => error instanceof ApiError && error.statusCode === 400,
  );
  await assert.rejects(
    service.requestPasswordRecovery({
      email: "person@example.com",
      slug: accessUrl.slug,
      ctx: "invalid-context",
    }),
    (error) => error instanceof ApiError && error.statusCode === 401,
  );

  assert.equal(calls.superAdminLookup.length, 0);
  assert.equal(calls.accessLookup.length, 0);
  assert.equal(calls.enqueue.length, 0);
});

test("production controller response is identical for eligible and ineligible addresses", async () => {
  const responseFor = async (result) => {
    const handler = createLocalForgotController({
      requestPasswordRecovery: async () => result,
      nodeEnv: "production",
    });
    const response = {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };
    let forwardedError = null;
    await handler({ body: { email: "person@example.com" } }, response, (error) => {
      forwardedError = error;
    });
    if (forwardedError) throw forwardedError;
    return { statusCode: response.statusCode, body: response.body };
  };

  assert.deepEqual(
    await responseFor({ queued: true, code: "123456", userId: "eligible-id" }),
    await responseFor({ queued: false }),
  );
});

test("controller accepts a missing optional URL context from the access page", async () => {
  let received;
  const handler = createLocalForgotController({
    requestPasswordRecovery: async (input) => {
      received = input;
      return { queued: false };
    },
    nodeEnv: "production",
  });
  const response = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({
    body: { email: "person@example.com", slug: accessUrl.slug, ctx: null },
    headers: {},
  }, response, (error) => { throw error; });

  assert.equal(received.slug, accessUrl.slug);
  assert.equal(received.ctx, null);
});

test("queue failures become a detail-free recovery service-unavailable error", async () => {
  const { service } = makeService({
    enqueuePasswordResetMail: async () => {
      throw new Error("private provider response for person@example.com, code 123456");
    },
  });
  await assert.rejects(
    service.requestPasswordRecovery({ email: "person@example.com", slug: accessUrl.slug }),
    (error) => {
      assert.equal(error.statusCode, 503);
      assert.deepEqual(error.details, { code: "recovery_queue_unavailable" });
      assert.doesNotMatch(error.message, /person@example\.com|123456|provider response/i);
      return true;
    },
  );
});

test("disabled recovery returns service-unavailable before looking up an account", async () => {
  const { service, calls } = makeService({ recoveryAvailable: false });

  await assert.rejects(
    service.requestPasswordRecovery({
      email: "person@example.com",
      slug: accessUrl.slug,
    }),
    (error) => error instanceof ApiError
      && error.statusCode === 503
      && error.details?.code === "recovery_queue_unavailable",
  );
  assert.equal(calls.resolve.length, 0);
  assert.equal(calls.accessLookup.length, 0);
  assert.equal(calls.superAdminLookup.length, 0);
  assert.equal(calls.enqueue.length, 0);
});

test("recovery lookups bind door id, role, entity, and local password in SQL", async () => {
  const calls = [];
  const lookups = createRecoveryUserLookups({
    query: async (sql, params) => {
      calls.push({ sql, params });
      return { rows: [{
        id: "creator-user",
        email: "person@example.com",
        password_hash: "local-hash",
        role: "form_creator",
        entity_id: "entity-a",
        access_url_id: "canonical-creator-url",
      }] };
    },
  });

  const user = await lookups.findAccessRecoveryUser({
    email: "person@example.com",
    accessUrlId: accessUrl._id,
    role: accessUrl.role,
    entityId: accessUrl.entityId,
  });

  assert.equal(user.passwordHash, "local-hash");
  assert.deepEqual(calls[0].params, ["person@example.com", accessUrl._id, accessUrl.role, accessUrl.entityId]);
  assert.match(calls[0].sql, /LOWER\(email\)\s*=\s*LOWER\(\$1\)/i);
  assert.match(calls[0].sql, /access_url_id\s*=\s*\$2/i);
  assert.match(calls[0].sql, /role\s*=\s*\$3/i);
  assert.match(calls[0].sql, /entity_id\s*=\s*\$4/i);
  assert.match(calls[0].sql, /password_hash\s+IS\s+NOT\s+NULL/i);
});

test("super-admin lookup accepts only the configured super-admin or legacy email", async () => {
  const calls = [];
  const lookups = createRecoveryUserLookups({
    query: async (sql, params) => {
      calls.push({ sql, params });
      return { rows: [] };
    },
  });

  await lookups.findSuperAdminRecoveryUser({
    email: "root@example.com",
    configuredEmail: "root@example.com",
  });
  assert.deepEqual(calls[0].params, ["root@example.com", "root@example.com"]);
  assert.match(calls[0].sql, /role\s*=\s*'super_admin'/i);
  assert.match(calls[0].sql, /role\s+IS\s+NULL/i);
  assert.match(calls[0].sql, /password_hash\s+IS\s+NOT\s+NULL/i);

  await lookups.findSuperAdminRecoveryUser({
    email: "root@example.com",
    configuredEmail: null,
  });
  assert.deepEqual(calls[1].params, ["root@example.com", null]);
});
