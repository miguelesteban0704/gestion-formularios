import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const usersPage = read("../src/pages/admin/Users.jsx");
const entityUsersPage = read("../src/pages/entity-admin/EntityUsers.jsx");
const adminKit = read("../src/components/admin/AdminKit.jsx");
const apiJs = read("../src/lib/api.js");
const services = read("../src/services/index.js");
const recoveryModal = read("../src/components/auth/RecoveryModal.jsx");
const localLogin = read("../src/pages/LocalLogin.jsx");

// Al crear un usuario NO aparece ningún modal verde/azul de resultado
// («Credenciales enviadas»): ese diálogo duplicaba el toast de confirmación
// y mostraba textos crípticos. El resultado (correo enviado o pendiente) se
// dice en el propio toast de «guardado», en palabras normales.

for (const [name, page] of [
  ["Users (super_admin)", usersPage],
  ["EntityUsers (admin de entidad)", entityUsersPage],
]) {
  test(`${name}: el alta no abre modal de resultado ni guarda estado «created»`, () => {
    assert.doesNotMatch(page, /<SuccessModal/);
    assert.doesNotMatch(page, /<InfoModal/);
    assert.doesNotMatch(page, /setCreated\(/);
    assert.doesNotMatch(page, /\[created, setCreated\]/);
    assert.doesNotMatch(page, /credentialsSentTitle|credentialsNotSentTitle/);
  });
}

test("Users: el toast de alta lleva la descripción humana según salga el correo", () => {
  assert.match(usersPage, /notifySaved\(rt\("userCreatedTitle"\), \{[\s\S]*?description: mail\?\.sent/);
  assert.match(usersPage, /rt\("credentialsSentBody"/);
  assert.match(usersPage, /rt\("credentialsNotSentBody"/);
});

test("EntityUsers: el toast de alta lleva la descripción humana según salga el correo", () => {
  assert.match(entityUsersPage, /notifySaved\(rt\("newCreator"\), \{[\s\S]*?description: mail\?\.sent/);
  assert.match(entityUsersPage, /rt\("credentialsSentBody"/);
  assert.match(entityUsersPage, /rt\("credentialsNotSentBody"/);
});

test("notifySaved reenvía la descripción al toast (sin descripción, comportamiento anterior)", () => {
  assert.match(
    adminKit,
    /export function notifySaved\(message, options = \{\}\) \{[\s\S]*?options\.description \? \{ description: options\.description \} : undefined/,
  );
});

// ── El modal verde de códigos del correo NO debe salir nunca ─────────────
// Era el interceptor de `lib/api.js`: ante cualquier respuesta con
// `mail.logs` disparaba `showMailDialogs`, que abría un AlertDialog por cada
// línea de diagnóstico del backend (success = verde, con el JSON crudo de
// APIMailer). Salía al CREAR usuarios y al REENVIAR el correo (solo `forgot`
// estaba exento con `__noMailDialogs`). El mecanismo se elimina entero: el
// resultado de un correo se dice con el toast de la acción, en palabras.

test("el interceptor de API ya no abre diálogos de correo ni lee logs del backend", () => {
  assert.doesNotMatch(apiJs, /showMailDialogs/);
  assert.doesNotMatch(apiJs, /mailLogs|mail\.logs/);
  assert.doesNotMatch(apiJs, /__noMailDialogs/);
  assert.equal(existsSync(new URL("../src/feedback/mailDialogs.ts", import.meta.url)), false);
  assert.doesNotMatch(services, /__noMailDialogs/);
});

test("reenviar el correo (super_admin y entidad) confirma solo con toast, sin modal", () => {
  for (const [name, page] of [
    ["Users (super_admin)", usersPage],
    ["EntityUsers (admin de entidad)", entityUsersPage],
  ]) {
    assert.doesNotMatch(page, /<SuccessModal|<InfoModal|<ErrorModal/, name);
    assert.doesNotMatch(page, /setOfflineError\(/, name);
    assert.match(page, /resendSent/, name);
  }
  assert.match(usersPage, /if \(mail\?\.sent\) notifySaved\(rt\("resendSent", user\.email\)/);
  assert.match(entityUsersPage, /if \(mail\?\.sent\) notifySaved\(rt\("resendSent", target\.email\)\)/);
});

test("la recuperación por correo ya no abre el SuccessModal verde: toast y paso siguiente", () => {
  assert.doesNotMatch(recoveryModal, /<SuccessModal/);
  assert.doesNotMatch(recoveryModal, /import \{ SuccessModal \}/);
  assert.match(recoveryModal, /toast\.success\(rt\("recoverySentTitle"\), \{ description: rt\("recoverySentBody", email\) \}\)/);
  assert.match(recoveryModal, /setAwaitingCode\(true\)/);
});

test("el portal del super_admin confirma el código enviado con toast, sin modal de resultado", () => {
  assert.doesNotMatch(localLogin, /forgotModalOpen/);
  assert.doesNotMatch(localLogin, /<Modal\b/);
  assert.match(localLogin, /toast\.success\(t\("accessCodeSentTitle"\), \{ description: t\("accessCodeSentBody"\) \}\)/);
  assert.doesNotMatch(localLogin, /setOfflineError\(/);
});
