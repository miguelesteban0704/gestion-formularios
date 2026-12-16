import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test from "node:test";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config();

const originalDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.ACCESS_URL_TEST_DATABASE_URL;
const originalUrlSecret = process.env.URL_SECRET;

function parseDatabaseUrl(raw) {
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function databaseName(url) {
  if (!url) return "";
  return decodeURIComponent(url.pathname.replace(/^\/+/, ""));
}

function sameDatabase(left, right) {
  if (!left || !right) return left === right;
  const normalizeHost = (hostname) => (
    ["127.0.0.1", "localhost", "::1"].includes(hostname) ? "loopback" : hostname.toLowerCase()
  );
  return normalizeHost(left.hostname) === normalizeHost(right.hostname)
    && left.port === right.port
    && databaseName(left) === databaseName(right)
    && left.username === right.username;
}

const parsedTestUrl = parseDatabaseUrl(testDatabaseUrl);
const parsedAppUrl = parseDatabaseUrl(originalDatabaseUrl);
const safeTestDatabase = parsedTestUrl
  && ["127.0.0.1", "localhost", "::1"].includes(parsedTestUrl.hostname)
  && databaseName(parsedTestUrl).endsWith("_test")
  && !sameDatabase(parsedTestUrl, parsedAppUrl);

test("requires a dedicated loopback database whose name ends in _test", () => {
  assert.ok(
    safeTestDatabase,
    "Set ACCESS_URL_TEST_DATABASE_URL to a loopback-only database ending in _test, distinct from DATABASE_URL.",
  );
});

test("migration consolidates duplicate entity-role URLs and remains idempotent", {
  skip: !safeTestDatabase,
}, async (t) => {
  const migrationPath = fileURLToPath(new URL("../db/migrations/accessUrlCanonical.js", import.meta.url));
  assert.ok(existsSync(migrationPath), "accessUrlCanonical.js migration module should exist");

  const { Pool } = await import("pg");
  const adminPool = new Pool({ connectionString: testDatabaseUrl });
  const schema = `access_url_test_${randomUUID().replaceAll("-", "")}`;
  let pool;
  let schemaCreated = false;

  try {
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;

    const scopedUrl = new URL(testDatabaseUrl);
    scopedUrl.searchParams.set("options", `-csearch_path=${schema}`);
    process.env.DATABASE_URL = scopedUrl.toString();
    process.env.URL_SECRET = "canonical-access-url-integration-test-secret";

    const db = await import("../config/db.js");
    pool = db.pool;

    await pool.query(`
      CREATE TABLE entities (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code text UNIQUE NOT NULL,
        name text NOT NULL,
        is_active boolean NOT NULL DEFAULT true
      );
      CREATE TABLE access_urls (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        entity_id uuid REFERENCES entities(id) ON DELETE CASCADE,
        role text NOT NULL,
        slug text UNIQUE NOT NULL,
        context text NOT NULL,
        is_active boolean NOT NULL DEFAULT true,
        use_count integer NOT NULL DEFAULT 0,
        created_by uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        role text,
        entity_id uuid REFERENCES entities(id) ON DELETE SET NULL,
        access_url_id uuid REFERENCES access_urls(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX users_entity_admin_entity_unique_idx
        ON users(entity_id)
        WHERE role = 'entity_admin' AND entity_id IS NOT NULL;
    `);

    const migration = await import("../db/migrations/accessUrlCanonical.js");
    const { rows: entityRows } = await pool.query(
      `INSERT INTO entities (code, name)
       VALUES
         ('canonical-a', 'Canonical A'),
         ('canonical-b', 'Canonical B'),
         ('canonical-c', 'Canonical C'),
         ('canonical-d', 'Canonical D')
       RETURNING id, code`,
    );
    const entityA = entityRows.find((entity) => entity.code === "canonical-a").id;
    const entityB = entityRows.find((entity) => entity.code === "canonical-b").id;
    const entityC = entityRows.find((entity) => entity.code === "canonical-c").id;
    const entityD = entityRows.find((entity) => entity.code === "canonical-d").id;
    const { rows: urls } = await pool.query(
      `INSERT INTO access_urls (entity_id, role, slug, context, is_active, use_count)
       VALUES
         ($1, 'form_creator', 'canonical-active', 'active-context', true, 2),
         ($1, 'form_creator', 'canonical-inactive', 'inactive-context', false, 999)
       RETURNING id, slug`,
      [entityA],
    );
    const activeUrl = urls.find((url) => url.slug === "canonical-active");
    const inactiveUrl = urls.find((url) => url.slug === "canonical-inactive");
    await pool.query(
      `INSERT INTO users (name, role, entity_id, access_url_id)
       VALUES
         ('Creator A', 'form_creator', $1, $2),
         ('Creator B', 'form_creator', $1, $2),
         ('Creator C', 'form_creator', $1, $3)`,
      [entityA, activeUrl.id, inactiveUrl.id],
    );

    await migration.applyAccessUrlCanonicalMigration({ withTransaction: db.withTransaction });

    const { rows: canonicalRows } = await pool.query(
      `SELECT id, slug, is_active FROM access_urls WHERE entity_id = $1 AND role = 'form_creator'`,
      [entityA],
    );
    assert.deepEqual(canonicalRows, [{
      id: activeUrl.id,
      slug: "canonical-active",
      is_active: true,
    }]);

    const { rows: linkedUsers } = await pool.query(
      `SELECT access_url_id FROM users WHERE entity_id = $1 AND role = 'form_creator' ORDER BY name`,
      [entityA],
    );
    assert.deepEqual(linkedUsers.map(({ access_url_id }) => access_url_id), [
      activeUrl.id,
      activeUrl.id,
      activeUrl.id,
    ]);

    const service = await import("../services/accessUrl.service.js");
    const { sealAccessContext, openAccessContext } = await import("../utils/urlCrypto.js");
    await service.assertAccessUrlFor({
      accessUrlId: activeUrl.id,
      entityId: entityA,
      role: "form_creator",
    });

    const activeContext = sealAccessContext({
      entityId: entityA,
      entityCode: "canonical-a",
      role: "form_creator",
      slug: activeUrl.slug,
    });
    await pool.query(`UPDATE access_urls SET context = $1 WHERE id = $2`, [activeContext, activeUrl.id]);
    const context = await service.getAccessUrlContext(activeUrl.slug, activeContext);
    assert.deepEqual(Object.keys(context.data).sort(), [
      "entity",
      "registrationAvailable",
      "role",
      "slug",
    ]);

    assert.equal(typeof service.ensureAccessUrl, "function", "ensureAccessUrl must be exported");

    await pool.query(`UPDATE access_urls SET is_active = false WHERE id = $1`, [activeUrl.id]);
    await assert.rejects(
      () => service.ensureAccessUrl({ entityId: entityA, role: "form_creator" }),
      (error) => error.statusCode === 409
        && error.details.code === "access_url_exists"
        && error.details.existingUrl._id === activeUrl.id
        && error.details.isActive === false,
    );
    await pool.query(`UPDATE access_urls SET is_active = true WHERE id = $1`, [activeUrl.id]);

    await pool.query(`UPDATE entities SET is_active = false WHERE id = $1`, [entityB]);
    await assert.rejects(
      () => service.ensureAccessUrl({ entityId: entityB, role: "form_creator" }),
      (error) => error.statusCode === 400,
    );
    await pool.query(`UPDATE entities SET is_active = true WHERE id = $1`, [entityB]);

    const created = await service.ensureAccessUrl({ entityId: entityC, role: "form_creator" });
    assert.equal(created.entityId, entityC);
    assert.equal(created.role, "form_creator");
    assert.deepEqual(openAccessContext(created.context), {
      v: 1,
      e: "canonical-c",
      eid: entityC,
      r: "form_creator",
      s: created.slug,
    });

    const raceResults = await Promise.allSettled([
      service.ensureAccessUrl({ entityId: entityD, role: "form_creator" }),
      service.ensureAccessUrl({ entityId: entityD, role: "form_creator" }),
    ]);
    const successfulCreate = raceResults.find((result) => result.status === "fulfilled");
    const conflict = raceResults.find((result) => result.status === "rejected");
    assert.ok(successfulCreate, "one concurrent request should create the URL");
    assert.ok(conflict, "the concurrent duplicate should receive a conflict");
    assert.equal(conflict.reason.statusCode, 409);
    assert.equal(conflict.reason.details.code, "access_url_exists");
    assert.equal(conflict.reason.details.existingUrl._id, successfulCreate.value._id);
    const { rows: racedUrls } = await pool.query(
      `SELECT id FROM access_urls WHERE entity_id = $1 AND role = 'form_creator'`,
      [entityD],
    );
    assert.equal(racedUrls.length, 1);

    const beforeRerun = await pool.query(
      `SELECT id, entity_id, role, slug FROM access_urls ORDER BY id`,
    );
    await migration.applyAccessUrlCanonicalMigration({ withTransaction: db.withTransaction });
    const afterRerun = await pool.query(
      `SELECT id, entity_id, role, slug FROM access_urls ORDER BY id`,
    );
    assert.deepEqual(afterRerun.rows, beforeRerun.rows);

    await pool.query(
      `INSERT INTO users (name, role, entity_id, access_url_id)
       VALUES ('Creator D', 'form_creator', $1, $2)`,
      [entityA, activeUrl.id],
    );
    const { rows: sharedCreators } = await pool.query(
      `SELECT id FROM users WHERE entity_id = $1 AND role = 'form_creator' AND access_url_id = $2`,
      [entityA, activeUrl.id],
    );
    assert.equal(sharedCreators.length, 4);

    await pool.query(
      `INSERT INTO users (name, role, entity_id, access_url_id)
       VALUES ('Admin A', 'entity_admin', $1, $2)`,
      [entityA, activeUrl.id],
    );
    await assert.rejects(
      () => pool.query(
        `INSERT INTO users (name, role, entity_id, access_url_id)
         VALUES ('Admin A2', 'entity_admin', $1, $2)`,
        [entityA, activeUrl.id],
      ),
      (error) => error.code === "23505"
        && error.constraint === "users_entity_admin_entity_unique_idx",
    );
    await pool.query(
      `INSERT INTO users (name, role, entity_id, access_url_id)
       VALUES ('Admin B', 'entity_admin', $1, NULL)`,
      [entityB],
    );
    await pool.query(
      `INSERT INTO access_urls (entity_id, role, slug, context)
       VALUES ($1, 'form_creator', 'canonical-entity-b', 'entity-b-context')`,
      [entityB],
    );
    await assert.rejects(
      () => pool.query(
        `INSERT INTO access_urls (entity_id, role, slug, context)
         VALUES ($1, 'form_creator', 'canonical-duplicate', 'duplicate-context')`,
        [entityA],
      ),
      (error) => error.code === "23505"
        && error.constraint === "access_urls_entity_role_unique_idx",
    );
    await pool.query(
      `INSERT INTO access_urls (entity_id, role, slug, context)
       VALUES (NULL, 'form_creator', 'synthetic-one', 'one'),
              (NULL, 'form_creator', 'synthetic-two', 'two')`,
    );

    const { rows: nullEntityUrls } = await pool.query(
      `SELECT id FROM access_urls WHERE entity_id IS NULL AND role = 'form_creator'`,
    );
    assert.equal(nullEntityUrls.length, 2);
  } finally {
    if (pool) await pool.end();
    if (schemaCreated) await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    await adminPool.end();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
    if (originalUrlSecret === undefined) delete process.env.URL_SECRET;
    else process.env.URL_SECRET = originalUrlSecret;
  }
});
