import assert from "node:assert/strict";
import test from "node:test";
import { pool } from "../config/db.js";
import * as entityAdmin from "../controllers/entityAdmin.controller.js";

const entityId = "10000000-0000-4000-8000-000000000001";
const actorId = "10000000-0000-4000-8000-000000000002";
const userId = "20000000-0000-4000-8000-000000000001";
const urlId = "30000000-0000-4000-8000-000000000001";

function userRow({
  id = userId,
  name = "Creator",
  email = "creator@example.test",
  username = "creator1",
  accessUrlId = urlId,
} = {}) {
  return {
    id,
    name,
    email,
    username,
    role: "form_creator",
    entity_id: entityId,
    access_url_id: accessUrlId,
    is_active: true,
    created_at: new Date("2026-12-23T12:00:00.000Z"),
  };
}

function urlRow({
  id = urlId,
  slug = "creator-entry",
  role = "form_creator",
  entity = entityId,
  active = true,
  context = "sealed-context",
} = {}) {
  return {
    id,
    entity_id: entity,
    entity_name: "Test entity",
    entity_code: "test-entity",
    role,
    slug,
    context,
    is_active: active,
    use_count: 0,
    created_by: actorId,
  };
}

function createDatabase({ urls = [], users = [], failUserInsert = false } = {}) {
  const state = { urls: [...urls], users: [...users], auditLogs: [], notifications: [] };
  const queries = [];
  let transactionState = null;
  let nextUrl = 0;
  let nextLog = 0;

  function execute(text, params = [], target = state) {
    queries.push({ text, params, transactional: target !== state });
    if (/SELECT \* FROM users WHERE LOWER\(email\)/i.test(text)) return { rows: [] };
    if (/SELECT \* FROM users WHERE LOWER\(username\)/i.test(text)) {
      return { rows: target.users.filter((row) => row.username === params[0]) };
    }
    if (/SELECT \* FROM users WHERE id = \$1/i.test(text)) {
      return { rows: target.users.filter((row) => row.id === params[0]) };
    }
    if (/SELECT \* FROM entities WHERE id = \$1/i.test(text)) {
      return {
        rows: [{
          id: entityId,
          name: "Test entity",
          code: "test-entity",
          is_active: true,
        }],
      };
    }
    if (/FROM access_urls u LEFT JOIN entities e/i.test(text)) {
      if (/u\.id = \$1/i.test(text)) return { rows: target.urls.filter((row) => row.id === params[0]) };
      if (/u\.id = ANY/i.test(text)) {
        const ids = params[0].map(String);
        return { rows: target.urls.filter((row) => ids.includes(String(row.id))) };
      }
      if (/u\.entity_id = \$1 AND u\.role = \$2/i.test(text)) {
        return { rows: target.urls.filter((row) => row.entity_id === params[0] && row.role === params[1]) };
      }
    }
    if (/INSERT INTO access_urls/i.test(text)) {
      const duplicate = target.urls.some((row) => row.entity_id === params[0] && row.role === params[1]);
      if (duplicate) return { rows: [] };
      nextUrl += 1;
      const row = urlRow({
        id: `30000000-0000-4000-8000-${String(nextUrl).padStart(12, "0")}`,
        entity: params[0],
        role: params[1],
        slug: params[2],
        context: params[3],
      });
      target.urls.push(row);
      return { rows: [row] };
    }
    if (/SELECT u\.id, u\.name, u\.email, u\.username, u\.role/i.test(text)) {
      const ids = params[0].map(String);
      return { rows: target.users.filter((row) => ids.includes(String(row.id))).map((row) => ({
        ...row,
        entity_name: "Test entity",
        entity_code: "test-entity",
      })) };
    }
    if (/INSERT INTO users/i.test(text)) {
      if (failUserInsert) throw new Error("simulated user insert failure");
      const row = userRow({
        id: `20000000-0000-4000-8000-${String(target.users.length + 1).padStart(12, "0")}`,
        name: params[0],
        email: params[1],
        username: params[2],
        accessUrlId: params[6],
      });
      target.users.push(row);
      return { rows: [row] };
    }
    if (/UPDATE users SET/i.test(text)) {
      const row = target.users.find((item) => item.id === params[0]);
      if (!row) return { rows: [] };
      if (/name = \$/i.test(text)) row.name = params[1];
      if (/is_active = \$/i.test(text)) row.is_active = params[params.length - 1];
      return { rows: [row] };
    }
    if (/DELETE FROM users WHERE id = \$1/i.test(text)) {
      target.users = target.users.filter((row) => row.id !== params[0]);
      return { rows: [] };
    }
    if (/UPDATE access_urls SET/i.test(text)) {
      const row = target.urls.find((item) => item.id === params[0]);
      if (!row) return { rows: [] };
      let index = 1;
      if (/slug = \$/i.test(text)) row.slug = params[index++];
      if (/context = \$/i.test(text)) row.context = params[index++];
      if (/is_active = \$/i.test(text)) row.is_active = params[index];
      return { rows: [row] };
    }
    if (/INSERT INTO audit_logs/i.test(text)) {
      nextLog += 1;
      const row = {
        id: `40000000-0000-4000-8000-${String(nextLog).padStart(12, "0")}`,
        action: params[2],
        entity_type: params[3],
        entity_id: params[4],
        details: JSON.parse(params[7]),
      };
      target.auditLogs.push(row);
      return { rows: [{ id: row.id }] };
    }
    if (/SELECT name, email FROM users WHERE id = \$1/i.test(text)) {
      return { rows: [{ name: "Entity admin", email: "admin@example.test" }] };
    }
    if (/INSERT INTO notifications/i.test(text)) {
      target.notifications.push({ userId: "active-superadmin", auditLogId: params[0] });
      return { rows: [] };
    }
    if (/UPDATE user_sessions/i.test(text)) return { rows: [] };
    return { rows: [] };
  }

  return {
    state,
    queries,
    async poolQuery(text, params) {
      return execute(text, params, state);
    },
    async connect() {
      return {
        async query(text, params) {
          if (/^BEGIN$/i.test(text)) {
            queries.push({ text, params, transactional: true });
            transactionState = structuredClone(state);
            return { rows: [] };
          }
          if (/^COMMIT$/i.test(text)) {
            queries.push({ text, params, transactional: true });
            Object.assign(state, transactionState);
            transactionState = null;
            return { rows: [] };
          }
          if (/^ROLLBACK$/i.test(text)) {
            queries.push({ text, params, transactional: true });
            transactionState = null;
            return { rows: [] };
          }
          return execute(text, params, transactionState || state);
        },
        release() {},
      };
    },
  };
}

async function withDatabase(database, run) {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const originalProvider = process.env.MAIL_PROVIDER;
  const originalApiKey = process.env.APIMAILER_API_KEY;
  pool.query = database.poolQuery;
  pool.connect = database.connect;
  process.env.MAIL_PROVIDER = "apimailer";
  delete process.env.APIMAILER_API_KEY;
  try {
    return await run();
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
    if (originalProvider === undefined) delete process.env.MAIL_PROVIDER;
    else process.env.MAIL_PROVIDER = originalProvider;
    if (originalApiKey === undefined) delete process.env.APIMAILER_API_KEY;
    else process.env.APIMAILER_API_KEY = originalApiKey;
  }
}

async function call(handler, { body = {}, params = {} } = {}) {
  const req = {
    user: { _id: actorId, role: "entity_admin", entityId },
    body,
    params,
    headers: {},
  };
  let statusCode = 200;
  let payload;
  let error;
  const res = {
    req,
    status(code) { statusCode = code; return this; },
    json(value) { payload = value; return value; },
  };
  await handler(req, res, (caught) => { error = caught; });
  return { statusCode, payload, error };
}

test("creating a manager without a selected URL commits a canonical URL, user, audit, and notices together", async () => {
  const database = createDatabase();
  await withDatabase(database, async () => {
    const result = await call(entityAdmin.createUser, {
      body: { name: "Creator", email: "creator@example.test", username: "creator1" },
    });

    assert.equal(result.error, undefined);
    assert.equal(result.statusCode, 201);
    assert.equal(database.state.urls.length, 1);
    assert.equal(database.state.users.length, 1);
    assert.deepEqual(
      database.state.auditLogs.map((log) => log.action).sort(),
      ["access_url.create", "user.create"],
    );
    assert.equal(database.state.notifications.length, 2);
    assert.ok(database.queries.some((query) => /INSERT INTO users/i.test(query.text) && query.transactional));
    assert.ok(database.queries.some((query) => /INSERT INTO audit_logs/i.test(query.text) && query.transactional));
  });
});

test("a failed manager insert rolls back a newly created URL and leaves no audit or notice", async () => {
  const database = createDatabase({ failUserInsert: true });
  await withDatabase(database, async () => {
    const result = await call(entityAdmin.createUser, {
      body: { name: "Creator", email: "creator@example.test", username: "creator1" },
    });

    assert.equal(result.error?.message, "simulated user insert failure");
    assert.equal(database.state.urls.length, 0);
    assert.equal(database.state.users.length, 0);
    assert.equal(database.state.auditLogs.length, 0);
    assert.equal(database.state.notifications.length, 0);
    assert.ok(database.queries.some((query) => /ROLLBACK/i.test(query.text)));
  });
});

test("using an existing canonical URL does not create or audit a duplicate URL", async () => {
  const database = createDatabase({ urls: [urlRow()] });
  await withDatabase(database, async () => {
    const result = await call(entityAdmin.createUser, {
      body: {
        name: "Creator",
        email: "creator@example.test",
        username: "creator1",
        accessUrlId: urlId,
      },
    });

    assert.equal(result.error, undefined);
    assert.equal(database.state.urls.length, 1);
    assert.deepEqual(database.state.auditLogs.map((log) => log.action), ["user.create"]);
    assert.equal(database.state.notifications.length, 1);
  });
});

test("an access-URL conflict reuses only an active canonical URL with matching entity and role", async () => {
  const database = createDatabase({ urls: [urlRow()] });
  await withDatabase(database, async () => {
    const result = await call(entityAdmin.createUser, {
      body: { name: "Creator", email: "creator@example.test", username: "creator1" },
    });

    assert.equal(result.error, undefined);
    assert.equal(database.state.urls.length, 1);
    assert.deepEqual(database.state.auditLogs.map((log) => log.action), ["user.create"]);
  });
});

test("confirmed user updates, deletion, and URL regeneration log inside their write transactions", async () => {
  const database = createDatabase({ urls: [urlRow()], users: [userRow()] });
  await withDatabase(database, async () => {
    const update = await call(entityAdmin.updateUser, {
      body: { name: "Renamed creator" },
      params: { id: userId },
    });
    const deletion = await call(entityAdmin.removeUser, { params: { id: userId } });
    const regeneration = await call(entityAdmin.regenerateAccessUrl, { params: { id: urlId } });

    assert.equal(update.error, undefined);
    assert.equal(deletion.error, undefined);
    assert.equal(regeneration.error, undefined);
    assert.deepEqual(
      database.state.auditLogs.map((log) => log.action),
      ["user.update", "user.delete", "access_url.regenerate"],
    );
    assert.equal(database.state.notifications.length, 3);
    assert.ok(database.queries.filter((query) => /INSERT INTO audit_logs/i.test(query.text)).every((query) => query.transactional));
    assert.ok(database.queries.filter((query) => /UPDATE users SET|DELETE FROM users|UPDATE access_urls SET/i.test(query.text)).every((query) => query.transactional));
  });
});
