import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const entities = readFileSync(
  new URL("../src/pages/admin/Entities.jsx", import.meta.url),
  "utf8",
);

test("entity status action receives and calls the parent toggle handler", () => {
  assert.match(entities, /onToggleStatus=\{toggleStatus\}/);
  assert.match(
    entities,
    /function EntityRow\(\{[^}]*onToggleStatus[^}]*\}\)/,
  );
  assert.match(entities, /onClick:\s*\(\)\s*=>\s*onToggleStatus\(entity\)/);
});
