import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* Diccionario real de LanguageContext: las claves nuevas de la comprobación en
   vivo deben existir en ambos idiomas. */
const langSrc = read("src/contexts/LanguageContext.jsx");
const enAt = langSrc.search(/^\s*en:\s*\{/m);
const esAt = enAt + langSrc.slice(enAt).search(/^\s*es:\s*\{/m);
const sections = { en: langSrc.slice(enAt, esAt), es: langSrc.slice(esAt) };
const keyIn = (lang, key) => new RegExp(`^\\s*${key}:\\s*"[^"]+"`, "m").test(sections[lang]);

const options = [
  { id: "o1", label: "Opción uno", label_i18n: { es: "Opción uno", en: "Option one" }, value: "o1" },
  { id: "o2", label: "Opción dos", label_i18n: { es: "Opción dos", en: "Option two" }, value: "o2" },
];
const likertColumns = [
  { value: 1, label: "Nunca", label_i18n: { es: "Nunca", en: "Never" } },
  { value: 2, label: "Siempre", label_i18n: { es: "Siempre", en: "Always" } },
];

const fields = [
  { id: "f_short_text", type: "short_text", label: "Nombre", placeholder: "Tu nombre", helpText: "Ayuda", required: true },
  { id: "f_long_text", type: "long_text", label: "Comentarios", description: "Cuéntanos más" },
  { id: "f_email", type: "email", label: "Correo" },
  { id: "f_phone", type: "phone", label: "Teléfono" },
  { id: "f_number", type: "number", label: "Edad", validation: { min: 1, max: 120 } },
  { id: "f_url", type: "url", label: "Sitio" },
  { id: "f_password", type: "password", label: "Clave" },
  { id: "f_address", type: "address", label: "Dirección" },
  { id: "f_province", type: "province", label: "Provincia" },
  { id: "f_municipality", type: "municipality", label: "Municipio" },
  { id: "f_gender", type: "gender", label: "Género" },
  { id: "f_education_level", type: "education_level", label: "Escolaridad" },
  { id: "f_dropdown", type: "dropdown", label: "Lista", options },
  { id: "f_radio", type: "radio", label: "Radio", options },
  { id: "f_checkbox", type: "checkbox", label: "Casillas", options },
  { id: "f_yes_no", type: "yes_no", label: "¿Sí o no?" },
  {
    id: "f_importancia",
    type: "importancia",
    label: "Prioridades",
    scale: { min: 1, max: 5, minLabel: "", maxLabel: "", labels: ["", "", "", "", ""] },
    options: [
      { id: "imp1", label: "Citas", label_i18n: { es: "Citas", en: "Appointments" } },
      { id: "imp2", label: "Otros", isOther: true },
    ],
  },
  {
    id: "f_likert_matrix",
    type: "likert_matrix",
    label: "Matriz",
    options: [
      { id: "row1", label: "Afirmación uno", label_i18n: { es: "Afirmación uno", en: "Statement one" } },
      { id: "row2", label: "Afirmación dos", label_i18n: { es: "Afirmación dos", en: "Statement two" } },
    ],
    likertPreset: "custom",
    likertColumns,
  },
  { id: "f_rank", type: "rank", label: "Orden", options },
  { id: "f_date", type: "date", label: "Fecha" },
  { id: "f_time", type: "time", label: "Hora" },
  { id: "f_score_rating", type: "score_rating", label: "Puntuación", scale: { min: 1, max: 5, minLabel: "Bajo", maxLabel: "Alto", labels: ["", "", "", "", ""] } },
  { id: "f_quality_rating", type: "quality_rating", label: "Calidad" },
  { id: "f_file", type: "file", label: "Archivo" },
  { id: "f_section", type: "section", label: "Sección" },
  { id: "f_heading", type: "heading", label: "Título", content: "Encabezado" },
  { id: "f_paragraph", type: "paragraph", label: "Párrafo", content: "Texto" },
  { id: "f_message", type: "message", label: "Aviso", content: "Mensaje" },
  { id: "f_image", type: "image", label: "Imagen", content: "https://example.com/a.png" },
];

function renderWithLanguage(vite, Component, props, language) {
  return vite.ssrLoadModule("/src/contexts/LanguageContext.jsx").then(({ LanguageProvider, useLanguage }) => {
    const Harness = () => {
      const { t, language: activeLanguage } = useLanguage();
      return React.createElement(Component, { ...props, t, language: activeLanguage });
    };
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key) => (key === "formly_language" ? language : null) },
    });
    try {
      return renderToStaticMarkup(
        React.createElement(LanguageProvider, null, React.createElement(Harness)),
      );
    } finally {
      if (previousStorage) {
        Object.defineProperty(globalThis, "localStorage", previousStorage);
      } else {
        delete globalThis.localStorage;
      }
    }
  });
}

test("comprobacionEnVivo_usanLasMismasClavesDelLanguageContextEnEsYEn", () => {
  for (const key of ["livePreview", "livePreviewIdle", "livePreviewPass", "livePreviewTryIt"]) {
    assert.ok(keyIn("es", key), `falta la clave ${key} en es`);
    assert.ok(keyIn("en", key), `falta la clave ${key} en en`);
  }
});

test("comprobacionEnVivo_noMantieneUnRenderParalelo", () => {
  const src = read("src/components/builder/ValidationSettings.jsx");
  assert.match(src, /<FieldRenderer[\s\S]*?field=\{field\}[\s\S]*?error=\{error\}[\s\S]*?answers=\{answers\}[\s\S]*?questions=\{questions\}/);
  assert.doesNotMatch(src, /SELECT_TYPES|SELECT_ICONS|getPriorityOptions|imp-live-preview|imp-live-row|PremiumSelect|PremiumImportancia|LikertMatrix/);
  assert.match(read("src/components/builder/FieldSettings.jsx"), /allQuestions=\{allQuestions\}/);
  const renderer = read("src/components/public/FieldRenderer.jsx");
  assert.match(renderer, /useOptionalLanguage/);
  assert.match(renderer, /t: tProp/);
  assert.match(read("src/contexts/LanguageContext.jsx"), /export function useOptionalLanguage\(\)/);
  assert.match(read("src/components/ui/Rating.jsx"), /useOptionalLanguage/);
});

test("comprobacionEnVivo_coincideConFieldRendererPublicadoParaCadaTipoYIdioma", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
  });

  try {
    const [{ ValidationSettings }, { FieldRenderer }] = await Promise.all([
      vite.ssrLoadModule("/src/components/builder/ValidationSettings.jsx"),
      vite.ssrLoadModule("/src/components/public/FieldRenderer.jsx"),
    ]);

    for (const language of ["es", "en"]) {
      for (const field of fields) {
        const common = {
          field,
          allQuestions: fields,
          language,
          answers: {},
          questions: fields,
          t: undefined,
        };
        const settingsHtml = await renderWithLanguage(vite, ValidationSettings, {
          ...common,
          setValidation: () => {},
          setRequired: () => {},
        }, language);
        const publishedHtml = await renderWithLanguage(vite, FieldRenderer, {
          field,
          value: undefined,
          onChange: () => {},
          language,
          answers: {},
          questions: fields,
        }, language);
        /* Los `useId()` de React cambian entre dos renderizados aislados: se
           normalizan para comparar el marcado del widget sin ese ruido. */
        const norm = (html) =>
          html
            .replace(/<link rel="preload"[^>]*>/g, "")
            .replace(/_R_[^"'\s]*_|_r_\d+_|«r\d+»|:r\d+:/g, "__ID__");
        assert.ok(
          norm(settingsHtml).includes(norm(publishedHtml)),
          `El widget de "${field.type}" (${language}) en la comprobación en vivo difiere del publicado`,
        );
      }
    }
  } finally {
    await vite.close();
  }
});

test("comprobacionEnVivo_incluyeOpcionesEscalaYEnlaceProvinciaMunicipioReales", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
  });

  try {
    const { ValidationSettings } = await vite.ssrLoadModule("/src/components/builder/ValidationSettings.jsx");
    const render = async (field, language = "es") =>
      renderWithLanguage(vite, ValidationSettings, {
        field,
        allQuestions: fields,
        setValidation: () => {},
        setRequired: () => {},
      }, language);

    const municipio = await render(fields.find((f) => f.id === "f_municipality"));
    assert.match(municipio, /form-province-f_province/, "el Municipio se enlaza a la Provincia de la formación");
    assert.match(municipio, /chrono-select-trigger/, "el Municipio usa ChronoSelect, no PremiumSelect");

    const radio = await render(fields.find((f) => f.id === "f_radio"), "en");
    assert.match(radio, /Option one/, "las opciones se resuelven en el idioma activo");

    const scale = await render(fields.find((f) => f.id === "f_score_rating"));
    assert.match(scale, /Bajo/, "los anclas configurados de la escala se pintan");
    assert.match(scale, /Alto/, "los anclas configurados de la escala se pintan");

    const matrix = await render(fields.find((f) => f.id === "f_likert_matrix"), "en");
    assert.match(matrix, /Statement one/, "las filas de la matriz se traducen");
    assert.match(matrix, /Never/, "las columnas personalizadas de la matriz se pintan");

    const importance = await render(fields.find((f) => f.id === "f_importancia"));
    assert.match(importance, /imp-rail/, "la comprobación usa el riel interactivo de Clasificación por escala");
    assert.doesNotMatch(importance, /imp-live-preview/, "ya no hay filas estáticas deshabilitadas");
  } finally {
    await vite.close();
  }
});
