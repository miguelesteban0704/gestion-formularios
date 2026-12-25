import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { createField, FIELD_DEFS } from "../src/lib/fieldTypes.js";
import { GENDER_OPTIONS, CUBA_EDUCATION_OPTIONS } from "../src/lib/inclusiveOptions.js";
import {
  defaultNomenclatorOptions,
  nomenclatorOptionsFor,
  specialOptionsFor,
} from "../src/lib/specialOptions.js";

/*
 * Género y Escolaridad son campos de lista desplegable con nomenclator
 * personalizable: la configuración muestra las opciones por defecto y permite
 * añadir, editar y eliminar cualquier opción ( igual que un dropdown ).
 */

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const settings = read("src/components/builder/FieldSettings.jsx");
const g = read("src/contexts/LanguageContext.jsx");

test("Género y Escolaridad son listas desplegables con nomenclator editable", () => {
  for (const type of ["gender", "education_level"]) {
    assert.equal(FIELD_DEFS[type].group, "choice");
    assert.equal(FIELD_DEFS[type].hasNomenclator, true);
    assert.equal(FIELD_DEFS[type].placeholder, "Seleccionar…");
  }
  assert.match(settings, /\{def\.hasNomenclator && \(/);
  assert.match(settings, /<Label>\{t\("nomenclatorOptions"\)\}<\/Label>/);
  assert.match(settings, /\{t\("nomenclatorDescription"\)\}/);
  assert.match(g, /nomenclatorOptions: "Opciones \(Nomenclador\)"/);
  assert.match(g, /nomenclatorOptions: "Options \(Nomenclator\)"/);
});

test("createField siembra las opciones por defecto en ambos idiomas con value estable", () => {
  for (const [type, catalog] of [
    ["gender", GENDER_OPTIONS],
    ["education_level", CUBA_EDUCATION_OPTIONS],
  ]) {
    const field = createField(type);
    assert.equal(field.customOptions.length, catalog.length);
    assert.deepEqual(
      field.customOptions.map((o) => o.value),
      catalog.map((o) => o.es)
    );
    assert.deepEqual(
      field.customOptions.map((o) => o.label),
      catalog.map((o) => o.es)
    );
    assert.ok(field.customOptions.every((o) => o.id && o.label_i18n?.es && o.label_i18n?.en));
    assert.deepEqual(
      specialOptionsFor(type, { language: "en", field }).map((o) => o.label),
      catalog.map((o) => o.en)
    );
    assert.deepEqual(
      specialOptionsFor(type, { language: "en", field }).map((o) => o.value),
      catalog.map((o) => o.es),
      "el value no cambia con el idioma"
    );
  }
});

test("nomenclatorOptionsFor muestra el catálogo por defecto y respeta customOptions vacío", () => {
  const defaultEs = defaultNomenclatorOptions("gender", "es");
  const defaultEn = defaultNomenclatorOptions("gender", "en");
  assert.equal(defaultEs.length, GENDER_OPTIONS.length);
  assert.equal(defaultEn[0].label, "Woman");
  assert.equal(defaultEn[0].value, "Mujer");

  assert.equal(nomenclatorOptionsFor("gender", { language: "es" }).length, GENDER_OPTIONS.length);
  const custom = [{ id: "c1", value: "Otra", label: "Otra", label_i18n: { es: "Otra", en: "Other" } }];
  assert.deepEqual(
    nomenclatorOptionsFor("gender", { field: { customOptions: custom } }),
    custom
  );
  assert.deepEqual(
    nomenclatorOptionsFor("gender", { field: { customOptions: [] } }),
    [],
    "una lista vacía no resucita las opciones por defecto"
  );
  assert.deepEqual(specialOptionsFor("gender", { field: { customOptions: [] } }), []);
});

test("specialOptionsFor resuelve label_i18n del autor y conserva opciones antiguas", () => {
  const field = {
    customOptions: [
      { id: "a", value: "Mujer", label: "Mujer", label_i18n: { es: "Mujer editada", en: "Edited woman" } },
      { id: "b", value: "Hombre", label: "Hombre" },
    ],
  };
  assert.deepEqual(specialOptionsFor("gender", { language: "es", field }), [
    { value: "Mujer", label: "Mujer editada" },
    { value: "Hombre", label: "Hombre" },
  ]);
  assert.deepEqual(specialOptionsFor("gender", { language: "en", field }), [
    { value: "Mujer", label: "Edited woman" },
    { value: "Hombre", label: "Hombre" },
  ]);
  // Si solo se editó un idioma, ese texto se reusa en el otro
  const oneLang = { customOptions: [{ value: "Mujer", label: "Mujer", label_i18n: { en: "Woman" } }] };
  assert.deepEqual(specialOptionsFor("gender", { language: "es", field: oneLang }), [
    { value: "Mujer", label: "Woman" },
  ]);
});

test("la opción nueva y el alta del catálogo están localizados en es/en", () => {
  assert.match(g, /newOptionLabel: "Option \{n\}"/);
  assert.match(g, /newOptionLabel: "Opción \{n\}"/);
  assert.match(settings, /t\("newOptionLabel", \{ n: current\.length \+ 1 \}\)/);
  assert.match(g, /initializeNomenclator: "Initialize with default options"/);
  assert.match(g, /initializeNomenclator: "Inicializar con opciones por defecto"/);
});

test("el editor ofrece añadir, editar y borrar opciones, y restablecer el catálogo", () => {
  const editor = settings.slice(
    settings.indexOf("{def.hasNomenclator && ("),
    settings.indexOf('{t("helpText")}', settings.indexOf("{def.hasNomenclator && ("))
  );
  assert.match(editor, /nomenclatorOptions\(\)\.map\(\(o\) =>/);
  assert.match(editor, /<Input\s+value=\{getI18nValue\(o\.label_i18n, activeLang, o\.label\)\}/);
  assert.match(editor, /updateNomenclatorOption\(o\.id, patch\)/);
  assert.match(editor, /<Button variant="ghost" size="icon-sm" onClick=\{\(\) => removeNomenclatorOption\(o\.id\)\}>/);
  assert.match(editor, /<Button variant="ghost" size="sm" onClick=\{addNomenclatorOption\}>/);
  assert.match(editor, /<Button variant="ghost" size="sm" onClick=\{restoreDefaultNomenclator\}>/);
  assert.match(settings, /const addNomenclatorOption = \(\) =>/);
  assert.match(settings, /const updateNomenclatorOption = \(id, updates\) =>/);
  assert.match(settings, /const removeNomenclatorOption = \(id\) =>/);
  // La condición «Misma pregunta» de Escolaridad usa también el nomenclator del campo.
  const conditionEditor = settings.slice(settings.indexOf("function ConditionEditor"));
  assert.match(conditionEditor, /specialOptionsFor\("education_level", \{ language: lang, field \}\)/);
});

test("SSR: la configuración de Género y Escolaridad pinta las opciones por defecto con alta, edición y borrado", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "formly_language" ? "es" : null) },
  });

  try {
    const [{ FieldSettings }, { LanguageProvider }, { createField: makeField }] = await Promise.all([
      vite.ssrLoadModule("/src/components/builder/FieldSettings.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
      vite.ssrLoadModule("/src/lib/fieldTypes.js"),
    ]);

    for (const [type, expected] of [
      ["gender", ["Mujer", "Hombre", "Prefiero autodescribir mi identidad", "Prefiero no responder"]],
      ["education_level", ["Sin escolaridad", "Primaria", "Universitario", "Postgrado"]],
    ]) {
      const html = renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(FieldSettings, {
            field: makeField(type),
            onChange: () => {},
            allQuestions: [],
            fieldIndex: 0,
          })
        )
      );
      assert.match(html, /Opciones \(Nomenclador\)/);
      assert.match(html, /Personaliza las opciones predefinidas/);
      assert.match(html, /Añadir opción/);
      assert.match(html, /Etiqueta de la opción en Español/);
      for (const label of expected) {
        assert.ok(html.includes(label), `${type}: falta la opción por defecto «${label}»`);
      }
      const catalog = type === "gender" ? GENDER_OPTIONS : CUBA_EDUCATION_OPTIONS;
      const inputs = (html.match(/aria-label="Etiqueta de la opción en Español"/g) || []).length;
      const deletes = (html.match(/lucide-x h-4 w-4/g) || []).length;
      assert.equal(inputs, catalog.length, `${type}: un input editable por opción`);
      assert.equal(deletes, catalog.length, `${type}: un botón de borrado por opción`);
    }
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete globalThis.localStorage;
    await vite.close();
  }
});
