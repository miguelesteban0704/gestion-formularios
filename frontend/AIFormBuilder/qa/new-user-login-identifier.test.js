import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const accessLogin = read("../src/pages/AccessLogin.jsx");
const accessDoor = read("../src/lib/accessDoor.js");
const activar = read("../src/pages/Activar.jsx");
const localLogin = read("../src/pages/LocalLogin.jsx");
const usersPage = read("../src/pages/admin/Users.jsx");
const recoveryModal = read("../src/components/auth/RecoveryModal.jsx");
const services = read("../src/services/index.js");

function sourceBlock(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `${start} should exist`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `${end} should follow ${start}`);
  return source.slice(startIndex, endIndex);
}

test("the shared access door never prefills a user's identifier", () => {
  assert.doesNotMatch(accessLogin, /location\.state\?\.(?:username|email)|navIdentifier|expectedRecoveryEmail|data\?\.user\?\.email|data\.user\.username/);
  assert.doesNotMatch(accessLogin, /puerta es personal|puerta personal/);
  assert.match(accessLogin, /const \[identifier, setIdentifier\] = useState\(""\)/);

  const resolve = sourceBlock(accessLogin, ".then((data) => {", ".catch((err) => {");
  assert.doesNotMatch(resolve, /setIdentifier/);
});

test("login and recovery retain the typed account identifier and door context", () => {
  assert.match(accessLogin, /loginLocal\(identifier,\s*password,\s*\{\s*slug,\s*ctx\s*\}\)/);
  const recovery = sourceBlock(accessLogin, "<RecoveryModal", "/>");
  assert.doesNotMatch(recovery, /expectedEmail/);
  assert.match(recoveryModal, /id="recovery-email"/);
  assert.match(recoveryModal, /localAuthApi\.forgot\(email,\s*accessDoor\)/);
  assert.match(services, /forgot: \(email, door = \{\}\) =>\s*api\.post\("\/auth\/local\/forgot", \{ email, \.\.\.door \}/);
});

test("the access door is scoped to an entity and role rather than one account", () => {
  assert.match(accessDoor, /compartida por entidad y rol/i);
  assert.doesNotMatch(accessDoor, /puerta personal|su propia puerta/i);
});

test("the super-admin create form still exposes username while the password stays edit-only", () => {
  assert.match(
    usersPage,
    /<AdminFieldGroup className="grid-cols-1 sm:grid-cols-2">\s*<AdminInput\s+id="adm-user-username"/,
  );
  assert.match(
    usersPage,
    /\{!isCreate && \(\s*<AdminInput\s+id="adm-user-password"/,
  );
});

test("activation may pass account identity to the personal super-admin portal, not the shared door", () => {
  assert.match(
    activar,
    /state: data\?\.email \|\| data\?\.username \? \{ email: data\.email, username: data\.username \} : undefined/,
  );
  assert.match(localLogin, /location\.state\?\.username/);
  assert.match(localLogin, /useState\(\(\) => \(navIdentifier \|\| ""\)\)/);
});

test("the super-admin portal prefills the account username instead of its email", () => {
  assert.match(
    localLogin,
    /setIdentifier\(\(prev\) => prev \|\| \(data\?\.username \|\| data\?\.email \|\| ""\)\)/,
  );
  // El endpoint debe exponer el usuario (no solo el correo) y el bootstrap
  // debe dar uno al super_admin, también a las cuentas antiguas sin él.
  const controller = read("../../../backend/controllers/localAuth.controller.js");
  assert.match(controller, /username: row\?\.username \|\| null/);
  const repo = read("../../../backend/repositories/user.repo.js");
  assert.match(repo, /export async function findSuperAdminIdentity/);
  const bootstrap = read("../../../backend/utils/bootstrap.js");
  assert.match(bootstrap, /ensureSuperAdminUsername/);
  assert.match(bootstrap, /INSERT INTO users \(name, email, username, password_hash, role, avatar_color\)/);
});
