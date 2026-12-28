import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { answerDisplay } from "../src/lib/responseDisplay.js";
import { yesNoDisplay } from "../src/lib/i18n.js";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* Diccionario real de LanguageContext (mismas claves que consume la app),
   sin copias traducidas en la prueba. */
const ctx = read("src/contexts/LanguageContext.jsx");
const enAt = ctx.search(/^\s*en:\s*\{/m);
const esAt = enAt + ctx.slice(enAt).search(/^\s*es:\s*\{/m);
const sections = { en: ctx.slice(enAt, esAt), es: ctx.slice(esAt) };
const valueOf = (lang, key) => {
  const m = sections[lang].match(new RegExp(`^\\s*${key}:\\s*"([^"]*)"`, "m"));
  return m ? m[1] : null;
};
const tFor = (lang) => (key) => valueOf(lang, key) ?? key;

test("yesNoDisplay_resuelveTodasLasFormasGuardadasConYesYNoDelLanguageContext", () => {
  for (const lang of ["es", "en"]) {
    const t = tFor(lang);
    for (const value of ["yes", "Yes", "YES", "y", "Sí", "si", "true", true, 1, "1"]) {
      assert.equal(yesNoDisplay(value, t), t("yes"), `${lang}: ${JSON.stringify(value)}`);
    }
    for (const value of ["no", "No", "NO", "n", "false", false, 0, "0"]) {
      assert.equal(yesNoDisplay(value, t), t("no"), `${lang}: ${JSON.stringify(value)}`);
    }
    assert.equal(yesNoDisplay("Otro texto", t), "Otro texto");
  }
  assert.equal(valueOf("es", "yes"), "Sí");
  assert.equal(valueOf("en", "yes"), "Yes");
  assert.equal(valueOf("es", "no"), "No");
  assert.equal(valueOf("en", "no"), "No");
});

test("answerDisplay_localizaSiNoEnPreguntasYesNoSinTocarTextoLibreNiLoGuardado", () => {
  const question = { id: "q1", type: "yes_no", label: "¿Volverías?" };
  const es = tFor("es");
  const en = tFor("en");
  const stored = [
    { type: "yes_no", value: "yes" },
    { type: "yes_no", value: "no" },
    { type: "yes_no", value: "Yes" },
    { type: "yes_no", value: "No" },
    { type: "yes_no", value: true },
    { type: "yes_no", value: false },
  ];
  for (const answer of stored) {
    assert.equal(answerDisplay(answer, es, question, "es"), es(answer.value === "yes" || answer.value === "Yes" || answer.value === true ? "yes" : "no"));
    assert.equal(answerDisplay(answer, en, question, "en"), en(answer.value === "yes" || answer.value === "Yes" || answer.value === true ? "yes" : "no"));
  }
  // Un texto libre que diga «yes» NO es una respuesta Sí/No y se respeta.
  assert.equal(answerDisplay({ type: "short_text", value: "yes" }, es, { type: "short_text" }, "es"), "yes");
  // El booleano heredado se localiza incluso sin definición de pregunta.
  assert.equal(answerDisplay({ type: "radio", value: true }, es, null, "es"), "Sí");
});

test("inboxUsaElMismoHelperCompartidoParaSusRespuestasSiNo", () => {
  const inbox = read("src/pages/Inbox.jsx");
  const shared = read("src/lib/responseDisplay.js");
  const i18n = read("src/lib/i18n.js");
  assert.match(inbox, /localizedStoredLabel, yesNoDisplay \} from "\.\.\/lib\/i18n\.js"/);
  assert.match(inbox, /return yesNoDisplay\(value, t\);/);
  assert.match(shared, /import \{ yesNoDisplay \} from "\.\/i18n\.js"/);
  assert.match(i18n, /export function yesNoDisplay\(value, t\)/);
  assert.match(i18n, /t\(value \? "yes" : "no"\)/);
  assert.match(i18n, /t\(key\)/);
  assert.doesNotMatch(inbox, /return value \? "Yes"/, "sin literales ingleses fijos");
  assert.doesNotMatch(shared, /return value \? "Yes"/, "sin literales ingleses fijos");
});

function renderInLanguage(LanguageProvider, Component, props, language) {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "formly_language" ? language : null) },
  });
  try {
    return renderToStaticMarkup(
      React.createElement(LanguageProvider, null, React.createElement(Component, props)),
    );
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, "localStorage", previousStorage);
    } else {
      delete globalThis.localStorage;
    }
  }
}

test("vistaPreviaYPublicadoResuelvenElCampoAddressConLanguageContext", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ FieldRenderer }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/public/FieldRenderer.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);
    const cases = [
      { label: "Address", language: "es", expected: "Dirección" },
      { label: "Address", language: "en", expected: "Address" },
      { label: "Dirección", language: "en", expected: "Address" },
      { label: "Dirección", language: "es", expected: "Dirección" },
      { label: "Full address", language: "es", expected: "Dirección completa" },
      { label: "Full address", language: "en", expected: "Full address" },
      { label: "Dirección particular", language: "es", expected: "Dirección particular" },
    ];
    for (const { label, language, expected } of cases) {
      const markup = renderInLanguage(
        LanguageProvider,
        FieldRenderer,
        {
          field: { id: "q-addr", type: "address", label, placeholder: "" },
          value: "",
          onChange: () => {},
          language,
          disabled: true,
        },
        language,
      );
      assert.ok(
        markup.includes(`>${expected}</label>`),
        `address (${label}, ${language}) debe pintar «${expected}»`,
      );
      assert.ok(
        markup.includes(`placeholder="${valueOf(language, "addressPlaceholder")}"`),
        `placeholder de address en ${language} desde LanguageContext`,
      );
    }
  } finally {
    await vite.close();
  }
});
