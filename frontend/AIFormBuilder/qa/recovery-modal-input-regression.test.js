import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const modal = readFileSync(
  new URL("../src/components/auth/RecoveryModal.jsx", import.meta.url),
  "utf8",
);
const language = readFileSync(
  new URL("../src/contexts/LanguageContext.jsx", import.meta.url),
  "utf8",
);

test("el Field del modal aplica el onChange que controla código y contraseñas", () => {
  const field = modal.slice(modal.indexOf("function Field({"));
  assert.match(field, /onChange,\s*onInput/);
  assert.match(field, /onChange=\{onChange\s*\|\|\s*onInput\}/);
  assert.match(modal, /onChange=\{handleCodeChange\}/);
  assert.match(modal, /onChange=\{handlePasswordChange\}/);
  assert.match(modal, /onChange=\{handleConfirmChange\}/);
  assert.match(modal, /const validatePassword = useCallback[\s\S]*?return !result;/);
});

test("el estado Válido usa la tinta semántica de éxito para texto e icono", () => {
  const field = modal.slice(modal.indexOf("function Field({"));
  assert.match(field, /text-\[var\(--color-success-ink\)\]/);
  assert.match(field, /showSuccess[\s\S]*successText/);
});

test("la etiqueta española de contraseña no contiene caracteres corruptos", () => {
  assert.match(language, /password:\s*"Contraseña"/);
  assert.doesNotMatch(language, /password:\s*"Contrase\?a"/);
});
