import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeAccessDoorUrl } from "../src/lib/accessDoor.js";
import { resolveDocumentTitle } from "../src/lib/pageTitle.js";

test("normaliza una URL absoluta del mismo origen y una ruta relativa /a/<slug>", () => {
  assert.equal(
    normalizeAccessDoorUrl("https://formly.local/a/entidad-gestion", "https://formly.local"),
    "/a/entidad-gestion",
  );
  assert.equal(
    normalizeAccessDoorUrl("/a/formularios", "https://formly.local"),
    "/a/formularios",
  );
});

test("rechaza una puerta externa o una ruta que no sea una puerta /a/<slug>", () => {
  assert.equal(
    normalizeAccessDoorUrl("https://externo.test/a/entidad-gestion", "https://formly.local"),
    null,
  );
  assert.equal(
    normalizeAccessDoorUrl("/panel/gestion", "https://formly.local"),
    null,
  );
  assert.equal(normalizeAccessDoorUrl("", "https://formly.local"), null);
});

test("una ruta desconocida conserva el título Página no encontrada aunque haya terminado una sesión", () => {
  const t = (key) => ({
    pageNotFound: "Página no encontrada",
  })[key] || key;

  assert.equal(
    resolveDocumentTitle({
      pathname: "/login",
      search: "",
      t,
      authPhase: "login",
    }),
    "CubaGob - Página no encontrada",
  );
  assert.equal(
    resolveDocumentTitle({
      pathname: "/ruta/desconocida",
      search: "",
      t,
      authPhase: null,
    }),
    "CubaGob - Página no encontrada",
  );
});

test("solo los gestores reciben el campo de puerta y todas las cadenas viven en LanguageContext", () => {
  const authContext = readFileSync(
    new URL("../src/contexts/AuthContext.jsx", import.meta.url),
    "utf8",
  );
  const modal = readFileSync(
    new URL("../src/components/auth/SessionExpiredModal.jsx", import.meta.url),
    "utf8",
  );
  const translations = readFileSync(
    new URL("../src/contexts/LanguageContext.jsx", import.meta.url),
    "utf8",
  );

  assert.match(authContext, /isManagerDoor=\{isEntityAdmin\(user\) \|\| isCreator\(user\)\}/);
  assert.match(modal, /isManagerDoor\s*\?[\s\S]*sessionExpiredAccessUrlPlaceholder/);
  for (const key of [
    "sessionExpiredAccessUrlLabel",
    "sessionExpiredAccessUrlPlaceholder",
    "sessionExpiredAccessUrlHint",
    "sessionExpiredAccessUrlGo",
    "sessionExpiredAccessUrlInvalid",
  ]) {
    assert.match(translations, new RegExp(key + ":"));
  }
});
