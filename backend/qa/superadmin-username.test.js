import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

/* ── Regresión del contrato (corre siempre) ─────────────────────────────────
   El portal oculto del super_admin precarga el identificador con el usuario,
   no con el correo. Para eso el endpoint debe devolver el username y el
   bootstrap debe dar uno al super_admin (incluidas las cuentas antiguas). */

test("el super_admin nace con usuario y el endpoint lo expone", () => {
  const bootstrap = read("../utils/bootstrap.js");
  assert.match(bootstrap, /INSERT INTO users \(name, email, username, password_hash, role, avatar_color\)/);
  assert.match(bootstrap, /ensureSuperAdminUsername/);
  assert.match(bootstrap, /UPDATE users SET username = \$1 WHERE id = \$2/);

  const repo = read("../repositories/user.repo.js");
  assert.match(repo, /export async function findSuperAdminIdentity/);

  const controller = read("../controllers/localAuth.controller.js");
  assert.match(controller, /username: row\?\.username \|\| null/);
});

/* ── Prueba real contra una BD de prueba dedicada (opcional) ────────────────
   Requiere SUPERADMIN_USERNAME_TEST_DATABASE_URL con un esquema/BD loopback
   que termine en `_test` y sea distinto de DATABASE_URL. Si no está, se omite:
   la contrato de arriba sigue cubriendo el wiring. */

const testDatabaseUrl = process.env.SUPERADMIN_USERNAME_TEST_DATABASE_URL || "";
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

test("bootstrap: el super_admin nace con usuario y se completa si falta", { skip: !safeTestDatabase }, async () => {
  const { Pool } = await import("pg");
  const adminPool = new Pool({ connectionString: testDatabaseUrl });
  const schema = `superadmin_user_${randomUUID().replaceAll("-", "")}`;
  let pool;
  const previousEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    SUPER_ADMIN_EMAIL: process.env.SUPER_ADMIN_EMAIL,
    SUPER_ADMIN_PASSWORD: process.env.SUPER_ADMIN_PASSWORD,
    SUPER_ADMIN_NAME: process.env.SUPER_ADMIN_NAME,
  };

  try {
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    await adminPool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await adminPool.query(`
      CREATE TABLE ${schema}.users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text,
        email text UNIQUE,
        username text UNIQUE,
        password_hash text,
        role text,
        avatar_color text
      )
    `);

    const scoped = new URL(testDatabaseUrl);
    scoped.searchParams.set("options", `-csearch_path=${schema}`);
    process.env.DATABASE_URL = scoped.toString();
    process.env.SUPER_ADMIN_EMAIL = "probe-root@example.com";
    process.env.SUPER_ADMIN_PASSWORD = "Probe-Root-2026!";
    process.env.SUPER_ADMIN_NAME = "Probe Root";

    const db = await import("../config/db.js");
    pool = db.pool;
    const { ensureSuperAdmin } = await import("../utils/bootstrap.js");

    const created = await ensureSuperAdmin();
    assert.equal(created.created, true, "el primer arranque crea el super_admin");

    const inserted = await pool.query(
      "SELECT email, username FROM users WHERE role = 'super_admin'",
    );
    assert.equal(inserted.rows.length, 1);
    assert.equal(inserted.rows[0].email, "probe-root@example.com");
    assert.match(inserted.rows[0].username, /^[a-z0-9._-]{3,32}$/, "nace con usuario derivado");

    // Cuenta anterior sin usuario: el siguiente arranque la completa sin
    // cambiar el correo ni la contraseña.
    await pool.query("UPDATE users SET username = NULL WHERE role = 'super_admin'");
    const backfill = await ensureSuperAdmin();
    assert.equal(backfill.created, false, "no recrea el super_admin");

    const after = await pool.query("SELECT email, username FROM users WHERE role = 'super_admin'");
    assert.equal(after.rows.length, 1);
    assert.equal(after.rows[0].email, "probe-root@example.com");
    assert.equal(after.rows[0].username, inserted.rows[0].username, "recupera el usuario derivado");
  } finally {
    if (pool) await pool.end().catch(() => {});
    await adminPool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(() => {});
    await adminPool.end().catch(() => {});
    process.env.DATABASE_URL = previousEnv.DATABASE_URL;
    process.env.SUPER_ADMIN_EMAIL = previousEnv.SUPER_ADMIN_EMAIL;
    process.env.SUPER_ADMIN_PASSWORD = previousEnv.SUPER_ADMIN_PASSWORD;
    process.env.SUPER_ADMIN_NAME = previousEnv.SUPER_ADMIN_NAME;
  }
});