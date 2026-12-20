import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const welcome = read("../services/welcome.service.js");
const localAuth = read("../controllers/localAuth.controller.js");
const mailService = read("../services/mail.service.js");

// El modal verde «con códigos» que salía al reenviar el correo se alimentaba
// de `mail.logs`: líneas de diagnóstico del backend (con el JSON crudo del
// proveedor) viajando en la respuesta HTTP. Los logs quedan en la consola del
// servidor; la respuesta solo lleva el resultado humano { sent, reason, to }.

test("el correo de bienvenida/activación no devuelve logs en la respuesta HTTP", () => {
  assert.match(welcome, /function sinLogsDeCorreo\(result\) \{[\s\S]*?const \{ logs: _logs, \.\.\.publico \} = result;/);
  assert.match(welcome, /return sinLogsDeCorreo\(await sendUserWelcomeEmail\(\{/);
});

test("la recuperación por código no devuelve mailLogs en la respuesta HTTP", () => {
  assert.doesNotMatch(localAuth, /mailLogs/);
  assert.doesNotMatch(localAuth, /sendPasswordResetCode|Correo enviado correctamente|FALLO al enviar correo de recuperación/);
  assert.match(localAuth, /data: \{ \.\.\.recoveryResponseData\(\{ nodeEnv, code, queued \}\) \}/);
});

test("recovery mail suppresses recipient, code, key, and raw provider diagnostics", () => {
  const recoverySender = mailService.slice(
    mailService.indexOf("export async function sendPasswordResetCode"),
    mailService.indexOf("export async function sendWelcomeEmail"),
  );
  assert.match(recoverySender, /redactDiagnostics:\s*true/);
  assert.doesNotMatch(recoverySender, /console\.(log|error)|logs:\s*result/);
  assert.match(mailService, /if \(!redactDiagnostics\) \{\s*console\.log\("\[mail\.service\] sendMail/);
  assert.match(mailService, /if \(redactDiagnostics\) \{\s*const safeError = new Error\("Mail provider failure"\)/);
});
