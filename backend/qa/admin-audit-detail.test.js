import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pool } from "../config/db.js";
import * as auditRepo from "../repositories/audit.repo.js";

const repoSource = readFileSync(new URL("../repositories/audit.repo.js", import.meta.url), "utf8");
const controller = readFileSync(new URL("../controllers/admin.controller.js", import.meta.url), "utf8");
const routes = readFileSync(new URL("../routes/admin.routes.js", import.meta.url), "utf8");

const auditId = "8e5d01d1-4f78-4c50-9bb6-8241f82005aa";

async function withPoolQuery(query, run) {
  const originalQuery = pool.query;
  pool.query = query;
  try {
    return await run();
  } finally {
    pool.query = originalQuery;
  }
}

test("getAuditLogById returns the exact sanitized audit record", async () => {
  const createdAt = new Date("2026-12-23T10:00:00.000Z");
  await withPoolQuery(async (text, params) => {
    assert.match(text, /FROM audit_logs l LEFT JOIN users u ON u\.id = l\.actor_id/);
    assert.match(text, /WHERE l\.id = \$1/);
    assert.deepEqual(params, [auditId]);
    return {
      rows: [{
        id: auditId,
        actor_id: "actor-1",
        actor_name: "Ana",
        actor_email: "ana@example.org",
        actor_role: "entity_admin",
        action: "form.update",
        entity_type: "form",
        entity_id: "form-1",
        ip: "127.0.0.1",
        user_agent: "test",
        details: { formTitle: "Summer survey", password: "must-not-leak" },
        created_at: createdAt,
      }],
    };
  }, async () => {
    const log = await auditRepo.getAuditLogById(auditId);
    assert.deepEqual(log, {
      _id: auditId,
      actorId: "actor-1",
      actorName: "Ana",
      actorEmail: "ana@example.org",
      actorRole: "entity_admin",
      action: "form.update",
      entityType: "form",
      entityId: "form-1",
      ip: "127.0.0.1",
      userAgent: "test",
      details: { formTitle: "Summer survey" },
      createdAt,
    });
  });
});

test("getAuditLogById entrega el antes/después saneado de una modificación", async () => {
  await withPoolQuery(async () => ({
    rows: [{
      id: auditId,
      actor_id: "actor-1",
      actor_name: "Ana",
      actor_email: "ana@example.org",
      actor_role: "super_admin",
      action: "user.update",
      entity_type: "user",
      entity_id: "user-1",
      ip: "127.0.0.1",
      user_agent: "test",
      details: {
        userName: "Ana Pérez",
        changes: {
          before: { role: "form_creator", password: "no-debe-salir" },
          after: { role: "entity_admin" },
        },
      },
      created_at: new Date("2026-12-24T10:00:00.000Z"),
    }],
  }), async () => {
    const log = await auditRepo.getAuditLogById(auditId);
    assert.deepEqual(log.details, {
      userName: "Ana Pérez",
      changes: { before: { role: "form_creator" }, after: { role: "entity_admin" } },
    });
  });
});

test("getAuditLogById returns null for a missing or purged log", async () => {
  await withPoolQuery(async (_text, params) => {
    assert.deepEqual(params, [auditId]);
    return { rows: [] };
  }, async () => {
    assert.equal(await auditRepo.getAuditLogById(auditId), null);
  });
});

test("the direct audit endpoint is super-admin-only and missing logs become 404", () => {
  assert.match(controller, /export const getAuditLogById\s*=\s*asyncHandler/);
  assert.match(controller, /auditRepo\.getAuditLogById\(req\.params\.id\)/);
  assert.match(controller, /if \(!log\) throw ApiError\.notFound/);
  assert.match(routes, /router\.get\(["']\/audit\/:id["'],\s*requireRole\("super_admin"\),\s*admin\.getAuditLogById\)/);

  const purgeRoute = routes.indexOf('router.post("/audit/retention/purge"');
  const detailRoute = routes.indexOf('router.get("/audit/:id"');
  assert.ok(purgeRoute >= 0 && detailRoute > purgeRoute, "the ID route must follow retention routes");
  assert.match(repoSource, /export async function getAuditLogById\(id\)/);
});
