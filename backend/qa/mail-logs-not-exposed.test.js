import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const welcome = read("../services/welcome.service.js");
const localAuth = read("../controllers/localAuth.controller.js");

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
  assert.match(localAuth, /data: \{ \.\.\.recoveryResponseData\(\{ nodeEnv: env\.nodeEnv, code, mailed \}\) \}/);
});
