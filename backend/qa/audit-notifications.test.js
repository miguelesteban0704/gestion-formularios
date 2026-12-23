import assert from "node:assert/strict";
import test from "node:test";
import { pool } from "../config/db.js";
import * as auditRepo from "../repositories/audit.repo.js";
import * as notificationRepo from "../repositories/notification.repo.js";
import { auditNow } from "../middleware/rbac.js";
import { addAuditClient, removeAuditClient } from "../services/realtimeStats.js";
import { withTransaction } from "../config/db.js";

const auditLogId = "20000000-0000-4000-8000-000000000001";
const now = new Date("2026-12-23T12:00:00.000Z");

async function withPoolQuery(query, run) {
  const originalQuery = pool.query;
  pool.query = query;
  try {
    return await run();
  } finally {
    pool.query = originalQuery;
  }
}

test("audit notifications link to the log and are idempotent for active superadmins", async () => {
  assert.equal(typeof notificationRepo.createAuditNotifications, "function");
  const statements = [];
  const client = {
    async query(text, params) {
      statements.push({ text, params });
      return { rows: [] };
    },
  };

  await notificationRepo.createAuditNotifications({ auditLogId, client });
  await notificationRepo.createAuditNotifications({ auditLogId, client });

  assert.equal(statements.length, 2);
  for (const { text, params } of statements) {
    assert.match(text, /INSERT INTO notifications/i);
    assert.match(text, /audit_log_id/i);
    assert.match(text, /ON CONFLICT\s*\(user_id,\s*audit_log_id\)\s*DO NOTHING/i);
    assert.match(text, /role\s*=\s*'super_admin'/i);
    assert.match(text, /is_active\s*=\s*true/i);
    assert.match(text, /deleted_at\s+IS NULL/i);
    assert.deepEqual(params, [auditLogId]);
    assert.doesNotMatch(text, /password|password_hash|token_hash|totp_secret/i);
  }
});

test("notification listing preserves form notices and maps linked audit details without secrets", async () => {
  await withPoolQuery(async (text, params) => {
    assert.match(text, /LEFT JOIN audit_logs/i);
    assert.deepEqual(params, ["superadmin-1", 30]);
    return {
      rows: [
        {
          id: "notice-audit",
          form_id: null,
          audit_log_id: auditLogId,
          type: "audit_change",
          source: "form.update",
          title: "Form changed",
          description: "",
          is_read: false,
          created_at: now,
          audit_action: "form.update",
          audit_entity_type: "form",
          audit_entity_id: "form-1",
          audit_details: {
            formTitle: "Summer survey",
            password: "not-visible",
            passwordHash: "not-visible",
            nested: { apiToken: "not-visible", changed: true },
          },
          audit_created_at: now,
          audit_log_join_id: auditLogId,
        },
        {
          id: "notice-form",
          form_id: "form-2",
          audit_log_id: null,
          type: "form_created",
          source: "blank",
          title: "A form was created",
          description: "Original form notice",
          is_read: true,
          created_at: now,
          audit_action: null,
          audit_entity_type: null,
          audit_entity_id: null,
          audit_details: null,
          audit_created_at: null,
        },
      ],
    };
  }, async () => {
    const notifications = await notificationRepo.listNotifications("superadmin-1");
    assert.deepEqual(notifications, [
      {
        id: "notice-audit",
        formId: null,
        auditLogId,
        type: "audit_change",
        source: "form.update",
        title: "Form changed",
        description: "",
        isRead: false,
        createdAt: now,
        auditLog: {
          _id: auditLogId,
          action: "form.update",
          entityType: "form",
          entityId: "form-1",
          details: { formTitle: "Summer survey", nested: { changed: true } },
          createdAt: now,
        },
      },
      {
        id: "notice-form",
        formId: "form-2",
        auditLogId: null,
        type: "form_created",
        source: "blank",
        title: "A form was created",
        description: "Original form notice",
        isRead: true,
        createdAt: now,
        auditLog: null,
      },
    ]);
  });
});

test("writeAudit returns its ID and removes credentials before persistence and SSE", async () => {
  const statements = [];
  const client = {
    async query(text, params) {
      statements.push({ text, params });
      if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(text)) return { rows: [] };
      if (/INSERT INTO audit_logs/i.test(text)) return { rows: [{ id: auditLogId }] };
      if (/SELECT name, email FROM users/i.test(text)) return { rows: [{ name: "Entity manager", email: "manager@example.test" }] };
      if (/INSERT INTO notifications/i.test(text)) return { rows: [] };
      throw new Error(`Unexpected query: ${text}`);
    },
    release() {},
  };

  const originalConnect = pool.connect;
  let poolUsed = false;
  pool.connect = async () => client;
  try {
    await withPoolQuery(async (text) => {
      poolUsed = true;
      throw new Error(`Unexpected pool query: ${text}`);
    }, async () => {
      const log = await withTransaction((transactionClient) => auditRepo.writeAudit(
        {
          actorId: "actor-1",
          actorRole: "entity_admin",
          action: "form.update",
          details: {
            formTitle: "Summer survey",
            password: "not-visible",
            passwordHash: "not-visible",
            nested: { token: "not-visible", changed: true },
          },
        },
        { client: transactionClient },
      ));

      assert.equal(log?._id, auditLogId);
      assert.equal(log.actorName, "Entity manager");
      assert.deepEqual(log.details, { formTitle: "Summer survey", nested: { changed: true } });
      const insert = statements.find(({ text }) => /INSERT INTO audit_logs/i.test(text));
      assert.equal(insert.params[7], JSON.stringify(log.details));
      assert.equal(poolUsed, false);
    });
  } finally {
    pool.connect = originalConnect;
  }
});

test("auditNow propagates transactional failures but remains best-effort without a client", async () => {
  const request = { headers: {}, user: { _id: "actor-1", role: "entity_admin" } };
  const error = new Error("database unavailable");
  const transactionalClient = {
    async query() {
      throw error;
    },
  };

  await withPoolQuery(async () => {
    throw error;
  }, async () => {
    await assert.rejects(
      auditNow(request, "form.update", {}, { client: transactionalClient }),
      error,
    );
    await assert.doesNotReject(auditNow(request, "form.update", {}));
  });
});

test("transactional audit events are emitted only after the transaction commits", async () => {
  const originalConnect = pool.connect;
  const client = {
    async query(text) {
      if (/INSERT INTO audit_logs/i.test(text)) return { rows: [{ id: auditLogId }] };
      if (/SELECT name, email FROM users/i.test(text)) return { rows: [] };
      if (/INSERT INTO notifications/i.test(text)) return { rows: [] };
      return { rows: [] };
    },
    release() {},
  };
  pool.connect = async () => client;
  const events = [];
  const response = { write: (event) => events.push(event) };
  addAuditClient(response);

  try {
    await withPoolQuery(async (text) => {
      if (/INSERT INTO audit_logs/i.test(text)) return { rows: [{ id: auditLogId }] };
      if (/SELECT name, email FROM users/i.test(text)) return { rows: [] };
      return { rows: [] };
    }, async () => {
      await withTransaction(async (transactionClient) => {
        await auditNow(
          { headers: {}, user: { _id: "actor-1", role: "entity_admin" } },
          "form.update",
          {},
          { client: transactionClient },
        );
        assert.equal(events.length, 0);
      });
      assert.equal(events.length, 1);
      assert.match(events[0], /event: audit_created/);
    });
  } finally {
    removeAuditClient(response);
    pool.connect = originalConnect;
  }
});

test("form-created notices use the caller's transaction client when supplied", async () => {
  let usedClient = false;
  let usedPool = false;
  const client = {
    async query(text, params) {
      usedClient = true;
      assert.match(text, /INSERT INTO notifications/i);
      assert.deepEqual(params.slice(0, 3), ["owner-1", "form-1", "blank"]);
      return { rows: [] };
    },
  };

  await withPoolQuery(async () => {
    usedPool = true;
    return { rows: [] };
  }, async () => {
    await notificationRepo.createFormCreatedNotification(
      "owner-1",
      { _id: "form-1", title: "Survey", creationSource: "blank" },
      client,
    );
    assert.equal(usedClient, true);
    assert.equal(usedPool, false);
  });
});
