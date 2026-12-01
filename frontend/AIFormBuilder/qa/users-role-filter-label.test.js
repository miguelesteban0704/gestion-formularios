import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const users = readFileSync(
  new URL("../src/pages/admin/Users.jsx", import.meta.url),
  "utf8",
);
const roleI18n = readFileSync(
  new URL("../src/lib/roleI18n.js", import.meta.url),
  "utf8",
);

test("the all-roles filter label is shortened to Todos in Spanish", () => {
  assert.match(users, /label:\s*rt\("allRoles"\)/);
  assert.match(roleI18n, /allRoles:\s*"All"/);
  assert.match(roleI18n, /allRoles:\s*"Todos"/);
});
