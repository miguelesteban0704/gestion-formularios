import assert from "node:assert/strict";
import test from "node:test";
import { pool } from "../config/db.js";
import { upsertFromIdentityProvider } from "../repositories/user.repo.js";

test("updating an existing identity-provider user does not require a transaction client", async () => {
  const originalQuery = pool.query;
  const row = {
    id: "10000000-0000-4000-8000-000000000001",
    name: "Existing user",
    email: "existing@example.test",
    external_id: "provider-user",
    role: "form_creator",
  };
  pool.query = async (text, params) => {
    if (/SELECT \* FROM users WHERE LOWER\(email\)/i.test(text)) return { rows: [row] };
    if (/UPDATE users/i.test(text)) return { rows: [{ ...row, name: params[1] }] };
    throw new Error(`Unexpected query: ${text}`);
  };

  try {
    const user = await upsertFromIdentityProvider({
      externalId: "provider-user",
      name: "Updated user",
      email: "existing@example.test",
    });

    assert.equal(user.name, "Updated user");
    assert.equal(user.externalId, "provider-user");
  } finally {
    pool.query = originalQuery;
  }
});
