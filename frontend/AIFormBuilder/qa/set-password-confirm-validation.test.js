import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const form = readFileSync(
  new URL("../src/components/auth/SetPasswordForm.jsx", import.meta.url),
  "utf8",
);

// «Coinciden» es igualdad pura: la longitud mínima es otra comprobación (la
// que habilita el botón), no parte del emparejamiento. Con la longitud dentro
// de `passwordsMatch`, dos contraseñas idénticas pero cortas enseñaban
// «Las contraseñas no coinciden» aunque sí coincidían.
test("coincidir es igualdad pura, sin la longitud mezclada", () => {
  assert.match(form, /const passwordsMatch = password === confirmPassword;/);
  assert.doesNotMatch(form, /passwordsMatch = password\.length >= 8/);
  // La longitud sigue exigida para poder guardar, pero aparte del mensaje.
  assert.match(form, /const passwordsLongEnough = password\.length >= 8;/);
  assert.match(form, /const ready = codeOk && passwordsLongEnough && passwordsMatch;/);
});

test("el aviso de no coincidir solo aparece tras escribir en «Confirmar nueva contraseña»", () => {
  // Nada de dispararlo desde el primer campo (`password.length > 0`).
  assert.doesNotMatch(form, /password\.length > 0 && !passwordsMatch/);
  assert.match(
    form,
    /const showMismatch = confirmTouched && confirmPassword\.length > 0 && !passwordsMatch;/,
  );
  assert.match(form, /error=\{showMismatch \? t\("passwordsDontMatch"\) : undefined\}/);
});

test("escribir (o pegar) en el segundo campo es lo que activa su validación", () => {
  assert.match(form, /const \[confirmTouched, setConfirmTouched\] = useState\(false\);/);
  assert.match(
    form,
    /const handleConfirmChange = \(event\) => \{\s*setConfirmPassword\(event\.target\.value\);\s*setConfirmTouched\(true\);/,
  );
  assert.match(form, /onChange=\{handleConfirmChange\}/);
  assert.match(form, /onPaste=\{handleConfirmPaste\}/);
  assert.match(form, /const handleConfirmPaste = \(\) => setConfirmTouched\(true\);/);
});

test("al guardar se limpia también el aviso para la próxima vez", () => {
  assert.match(form, /setConfirmTouched\(false\);/);
});
