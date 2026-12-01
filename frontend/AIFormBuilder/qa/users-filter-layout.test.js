import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const users = readFileSync(
  new URL("../src/pages/admin/Users.jsx", import.meta.url),
  "utf8",
);

test("user filters give search, role, and status explicit width in one desktop row", () => {
  const filterGrid = users.match(
    /<AdminPanel className="p-5 sm:p-6">\s*<div className="grid gap-4 ([^"]+)">/,
  )?.[1] ?? "";

  assert.match(
    filterGrid,
    /lg:grid-cols-\[minmax\(0,1\.3fr\)_minmax\(12rem,0\.8fr\)_minmax\(0,1\.1fr\)\]/,
  );
});
