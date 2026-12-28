import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

/* ── Regresión del contrato (corre siempre) ─────────────────────────────────
   El repo perdió exports al reescribirse el archivo (`updateLastActive`
   dejó de existir y el toast mostraba `sessionRepo.updateLastActive is not
   a function`). La purga debe recibir la sesión actual y no borrarla, aunque
   esté fuera de la ventana de 30 días. */

test("el repo mantiene updateLastActive y la purga con sesión actual protegida", () => {
  const repo = read("../repositories/session.repo.js");
  assert.match(repo, /export async function updateLastActive\(jti\)/);
  assert.match(repo, /export async function deleteSessionsOlderThan\(userId, days, keepJti\)/);
  assert.match(repo, /jti <> \$3/);
  assert.match(repo, /keepJti \|\| null/);
  // La purga necesita el rowCount: el helper `query` solo devuelve `rows`,
  // así que esta consulta va por `pool.query` (si se "arregla" con `query`,
  // el endpoint responde deleted: 0 aunque borre).
  assert.match(repo, /import \{ pool, query \} from "\.\.\/config\/db\.js"/);
  assert.match(repo, /const \{ rowCount \} = await pool\.query\(/);

  const controller = read("../controllers/settings.controller.js");
  assert.match(controller, /export const purgeOldSessions/);
  assert.match(controller, /deleteSessionsOlderThan\(userId, 30, req\.token\?\.jti\)/);

  const routes = read("../routes/settings.routes.js");
  assert.match(routes, /router\.delete\("\/sessions\/purge",\s*settingsCtrl\.purgeOldSessions\)/);
});

/* ── Prueba real contra una BD de prueba dedicada (opcional) ───────────────
   Requiere SESSION_PURGE_TEST_DATABASE_URL con un esquema/BD loopback que
   termine en `_test` y sea distinto de DATABASE_URL. Si no está, se omite:
   la contrato de arriba sigue cubriendo el wiring. */

const testDatabaseUrl = process.env.SESSION_PURGE_TEST_DATABASE_URL || "";
let parsedTestUrl = null;
try {
  parsedTestUrl = testDatabaseUrl ? new URL(testDatabaseUrl) : null;
} catch {
  parsedTestUrl = null;
}
const appDatabaseUrl = process.env.DATABASE_URL || "";
const safeTestDatabase = Boolean(
  parsedTestUrl
  && ["127.0.0.1", "localhost", "::1"].includes(parsedTestUrl.hostname)
  && decodeURIComponent(parsedTestUrl.pathname.replace(/^\/+/, "")).endsWith("_test")
  && parsedTestUrl.toString() !== appDatabaseUrl,
);

test("purga: borra más de 30 días y conserva la sesión actual", { skip: !safeTestDatabase }, async () => {
  const { Pool } = await import("pg");
  const adminPool = new Pool({ connectionString: testDatabaseUrl });
  const schema = `sessions_purge_${randomUUID().replaceAll("-", "")}`;
  let pool;

  try {
    await adminPool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await adminPool.query(`CREATE SCHEMA ${schema}`);

    const scoped = new URL(testDatabaseUrl);
    scoped.searchParams.set("options", `-csearch_path=${schema}`);
    process.env.DATABASE_URL = scoped.toString();

    const db = await import("../config/db.js");
    pool = db.pool;
    const repo = await import("../repositories/session.repo.js");

    await pool.query(`
      CREATE TABLE user_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        jti text NOT NULL UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now(),
        is_active boolean NOT NULL DEFAULT true
      )
    `);

    const userId = randomUUID();
    await pool.query(
      `INSERT INTO user_sessions (user_id, jti, created_at) VALUES
        ($1, 'old', NOW() - INTERVAL '40 days'),
        ($1, 'recent', NOW() - INTERVAL '5 days'),
        ($1, 'current', NOW() - INTERVAL '100 days')`,
      [userId],
    );

    const deleted = await repo.deleteSessionsOlderThan(userId, 30, "current");
    assert.equal(deleted, 1, "solo la sesión de 40 días debe borrarse");
    const kept = await pool.query("SELECT jti FROM user_sessions WHERE user_id = $1 ORDER BY jti", [userId]);
    assert.deepEqual(kept.rows.map((r) => r.jti), ["current", "recent"]);

    // Sin jti de respaldo, la sesión de 100 días también sale; la de 5 días, no.
    const deletedWithoutKeep = await repo.deleteSessionsOlderThan(userId, 30, null);
    assert.equal(deletedWithoutKeep, 1);
    const remaining = await pool.query("SELECT jti FROM user_sessions WHERE user_id = $1", [userId]);
    assert.deepEqual(remaining.rows.map((r) => r.jti), ["recent"]);
  } finally {
    if (pool) await pool.end().catch(() => {});
    await adminPool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(() => {});
    await adminPool.end().catch(() => {});
  }
});