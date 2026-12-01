import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const users = readFileSync(
  new URL("../src/pages/admin/Users.jsx", import.meta.url),
  "utf8",
);
const chronoSelect = readFileSync(
  new URL("../src/components/ui/ChronoSelect.jsx", import.meta.url),
  "utf8",
);
const roleOptions = users.match(/const ROLE_OPTIONS = \[([\s\S]*?)\n  \];/)?.[1] ?? "";

test("role filter uses ChronoSelect and keeps its accessible name", () => {
  assert.match(
    users,
    /import \{\s*ChronoSelect\s*\} from "\.\.\/\.\.\/components\/ui\/ChronoSelect\.jsx"/,
  );
  assert.match(users, /const ROLE_OPTIONS = \[/);
  const picker = users.match(/<ChronoSelect([\s\S]*?)\/>/)?.[1] ?? "";
  assert.match(picker, /options=\{ROLE_OPTIONS\}/);
  assert.match(picker, /value=\{role\}/);
  assert.match(picker, /onChange=\{setRole\}/);
  assert.match(picker, /ariaLabel=\{roleFilterAccessibleName\}/);
  assert.equal((chronoSelect.match(/aria-label=\{ariaLabel\}/g) || []).length, 2);
});

test("role options render the same icons as the former segmented filter", () => {
  for (const [value, icon] of [
    ["", "LayoutGrid"],
    ["super_admin", "ShieldCheck"],
    ["entity_admin", "UserShield"],
    ["form_creator", "ClipboardList"],
  ]) {
    assert.match(
      roleOptions,
      new RegExp(`\\{ value: "${value}", label: [^,]+, icon: <${icon}\\b`),
    );
  }
  assert.match(chronoSelect, /\{opt\.icon \?\? null\}/);
});
