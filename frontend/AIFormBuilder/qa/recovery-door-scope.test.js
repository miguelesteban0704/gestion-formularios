import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accessLogin = read("../src/pages/AccessLogin.jsx");
const recoveryModal = read("../src/components/auth/RecoveryModal.jsx");
const services = read("../src/services/index.js");
const servicesTypes = read("../src/services/index.d.ts");
const connectivity = read("../src/lib/connectivity.js");
const localLogin = read("../src/pages/LocalLogin.jsx");
const language = read("../src/contexts/LanguageContext.jsx");
const inputRegression = read("./recovery-modal-input-regression.test.js");

test("AccessLogin passes the current door context to the recovery modal", () => {
  assert.match(accessLogin, /<RecoveryModal[\s\S]*?accessDoor=\{\{\s*slug,\s*ctx\s*\}\}/);
});

test("forgot posts slug and ctx without adding a client role", () => {
  assert.match(
    services,
    /forgot:\s*\(email,\s*door\s*=\s*\{\}\)\s*=>[\s\S]*?"\/auth\/local\/forgot"[\s\S]*?\{\s*email,\s*\.\.\.door\s*\}/,
  );
  const forgotApi = services.match(/forgot:\s*\(email,\s*door\s*=\s*\{\}\)\s*=>[\s\S]*?\),/);
  assert.ok(forgotApi);
  assert.doesNotMatch(forgotApi[0], /role/);
  assert.match(localLogin, /localAuthApi\.forgot\(email\)/);
  assert.match(servicesTypes, /forgot\(email:\s*string,\s*door\?:\s*\{\s*slug\?:\s*string;\s*ctx\?:\s*string\s*\|\s*null\s*\}\):\s*Promise<ApiValue>/);
});

test("RecoveryModal uses a browser-only guard and keeps POST failures on email", () => {
  assert.match(recoveryModal, /guard\("forgot",\s*\{\s*skipHealthProbe:\s*true\s*\}\)/);
  assert.doesNotMatch(recoveryModal, /fetch\(|\/health/);
  assert.match(recoveryModal, /await localAuthApi\.forgot\(email,\s*accessDoor\)/);
  assert.match(recoveryModal, /setAwaitingCode\(true\)/);
  assert.match(recoveryModal, /details\?\.code\s*===\s*"recovery_queue_unavailable"/);
  assert.match(connectivity, /skipHealthProbe/);
  assert.match(connectivity, /navigator\.onLine/);
});

test("recovery acknowledgement and queue error are neutral and localized", () => {
  assert.match(language, /recoveryRequestReceivedTitle:\s*"Request received"/);
  assert.match(language, /recoveryRequestReceivedTitle:\s*"Solicitud recibida"/);
  assert.match(language, /instructions may arrive/i);
  assert.match(language, /recibirás instrucciones en breve/i);
  assert.match(language, /recoveryQueueUnavailable:/);
  assert.match(language, /accessRecoverSubtitle:\s*"If the email is associated with an account that can access this page, instructions may arrive shortly\."/);
  assert.match(language, /accessRecoverSubtitle:\s*"Si el correo está asociado a una cuenta con acceso a esta página, recibirás instrucciones en breve\."/);
  assert.doesNotMatch(recoveryModal, /recoverySent(Title|Body)/);
  assert.doesNotMatch(localLogin, /accessCodeSent(Title|Body)/);
  assert.match(localLogin, /recovery_queue_unavailable/);
});

test("existing RecoveryModal input regression source remains available", () => {
  assert.match(inputRegression, /handleCodeChange/);
  assert.match(inputRegression, /handlePasswordChange/);
  assert.match(inputRegression, /handleConfirmChange/);
});
