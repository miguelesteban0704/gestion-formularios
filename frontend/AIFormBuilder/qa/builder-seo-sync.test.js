import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");

function renderInLanguage(LanguageProvider, Component, props, language) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "formly_language" ? language : null) },
  });
  try {
    return renderToStaticMarkup(
      React.createElement(LanguageProvider, null, React.createElement(Component, props)),
    );
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
}

test("SEO patches update the form title/description and settings together", async () => {
  const { linkedSeoTitlePatch, linkedSeoDescriptionPatch, linkedSeoTitleValue, linkedSeoDescriptionValue } =
    await import("../src/lib/formSeoSync.js");

  const form = {
    title: "Encuesta original",
    description: "Descripción original",
    settings: { primaryColor: "#00D2FF", seoTitle: "", seoDescription: "" },
  };

  const titlePatch = linkedSeoTitlePatch(form, "Título desde SEO");
  assert.equal(titlePatch.title, "Título desde SEO");
  assert.equal(titlePatch.settings.seoTitle, "Título desde SEO");
  assert.equal(titlePatch.settings.primaryColor, "#00D2FF");

  const descPatch = linkedSeoDescriptionPatch(form, "Descripción desde SEO");
  assert.equal(descPatch.description, "Descripción desde SEO");
  assert.equal(descPatch.settings.seoDescription, "Descripción desde SEO");
  assert.equal(descPatch.settings.primaryColor, "#00D2FF");

  assert.equal(linkedSeoTitleValue(form), "Encuesta original");
  assert.equal(linkedSeoDescriptionValue(form), "Descripción original");
  assert.equal(linkedSeoTitleValue({ ...form, settings: { ...form.settings, seoTitle: "Meta" } }), "Meta");
});

test("SettingsPanel SEO fields mirror the form title/description and write both sides", async () => {
  const vite = await createServer({
    root,
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ SettingsPanel }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/builder/SettingsPanel.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);
    const form = {
      _id: "seo-sync",
      theme: "minimal",
      title: "Encuesta de satisfacción",
      description: "Cuéntanos tu opinión",
      settings: {
        primaryColor: "#00D2FF",
        logo: "",
        borderRadius: 12,
        submitButtonText: "",
        thankYouMessage: "",
        showProgressBar: true,
        seoTitle: "",
        seoDescription: "",
      },
      questions: [],
    };

    for (const language of ["es", "en"]) {
      const markup = renderInLanguage(LanguageProvider, SettingsPanel, { form, onChange: () => {} }, language);
      assert.ok(markup.includes('value="Encuesta de satisfacción"'), `SEO title mirrors form title in ${language}`);
      assert.ok(markup.includes('>Cuéntanos tu opinión</textarea>'), `SEO description mirrors form description in ${language}`);
      assert.ok(
        markup.includes('placeholder="Encuesta de satisfacción"'),
        `SEO placeholder still resolves the form title in ${language}`,
      );
    }

    const explicit = {
      ...form,
      settings: { ...form.settings, seoTitle: "Meta título", seoDescription: "Meta descripción" },
    };
    const explicitMarkup = renderInLanguage(LanguageProvider, SettingsPanel, { form: explicit, onChange: () => {} }, "es");
    assert.ok(explicitMarkup.includes('value="Meta título"'));
    assert.ok(explicitMarkup.includes('>Meta descripción</textarea>'));
  } finally {
    await vite.close();
  }

  const panel = read("src/components/builder/SettingsPanel.jsx");
  assert.match(panel, /onChange=\{\(e\) => onChange\(linkedSeoTitlePatch\(form, e\.target\.value\)\)\}/);
  assert.match(panel, /onChange=\{\(e\) => onChange\(linkedSeoDescriptionPatch\(form, e\.target\.value\)\)\}/);

  const builder = read("src/pages/Builder.jsx");
  assert.equal(
    (builder.match(/linkedSeoTitlePatch\(/g) || []).length,
    2,
    "header and canvas title inputs both sync SEO",
  );
  assert.match(builder, /linkedSeoDescriptionPatch\(p, e\.target\.value\)/);
});
