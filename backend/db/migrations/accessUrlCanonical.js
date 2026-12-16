import { chooseCanonicalUrl } from "../../utils/accessUrlCanonical.js";

export async function applyAccessUrlCanonicalMigration({ withTransaction }) {
  if (typeof withTransaction !== "function") {
    throw new TypeError("applyAccessUrlCanonicalMigration requires withTransaction");
  }

  await withTransaction(async (client) => {
    await client.query("LOCK TABLE access_urls, users IN SHARE ROW EXCLUSIVE MODE");

    const { rows } = await client.query(`
      SELECT
        access.id,
        access.entity_id,
        access.role,
        access.is_active,
        access.use_count,
        access.created_at,
        COUNT(users.id)::integer AS assigned_count
      FROM access_urls access
      LEFT JOIN users ON users.access_url_id = access.id
      WHERE access.entity_id IS NOT NULL
      GROUP BY access.id
      ORDER BY access.entity_id, access.role
    `);

    const groups = new Map();
    for (const row of rows) {
      const key = `${row.entity_id}\u0000${row.role}`;
      const candidates = groups.get(key) || [];
      candidates.push({
        id: row.id,
        isActive: row.is_active,
        useCount: row.use_count,
        assignedCount: row.assigned_count,
        createdAt: row.created_at,
      });
      groups.set(key, candidates);
    }

    for (const candidates of groups.values()) {
      if (candidates.length < 2) continue;

      const canonical = chooseCanonicalUrl(candidates);
      const duplicateIds = candidates
        .filter((candidate) => candidate.id !== canonical.id)
        .map((candidate) => candidate.id);
      await client.query(
        `UPDATE users SET access_url_id = $1 WHERE access_url_id = ANY($2::uuid[])`,
        [canonical.id, duplicateIds],
      );
      await client.query(
        `DELETE FROM access_urls WHERE id = ANY($1::uuid[])`,
        [duplicateIds],
      );
    }

    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS access_urls_entity_role_unique_idx
      ON access_urls(entity_id, role)
    `);
  });
}
