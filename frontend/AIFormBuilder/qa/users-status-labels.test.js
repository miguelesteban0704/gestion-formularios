import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const users = readFileSync(
  new URL("../src/pages/admin/Users.jsx", import.meta.url),
  "utf8",
);
const languageContext = readFileSync(
  new URL("../src/contexts/LanguageContext.jsx", import.meta.url),
  "utf8",
);

test("account status uses localized past-tense labels", () => {
  assert.match(
    users,
    /active \? t\("usersStatusActivated"\) : t\("usersStatusDeactivated"\)/,
  );
  assert.match(languageContext, /usersStatusActivated:\s*"Activated"/);
  assert.match(languageContext, /usersStatusDeactivated:\s*"Deactivated"/);
  assert.match(languageContext, /usersStatusActivated:\s*"Activado"/);
  assert.match(languageContext, /usersStatusDeactivated:\s*"Desactivado"/);
});
