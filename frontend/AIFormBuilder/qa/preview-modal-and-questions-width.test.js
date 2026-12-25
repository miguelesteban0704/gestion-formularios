import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

/*
 * El modal de vista previa del builder y el bloque de preguntas del formulario
 * publicado comparten `FormView`: ampliar el diálogo sin ampliar el formulario
 * dejaría el contenido estrecho y demasiado aire a los lados. Ambos crecen.
 */
const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const builder = read("pages/Builder.jsx");
const formView = read("components/public/FormView.jsx");

test("previewModalUsesTheWider2xlDialogSize", () => {
  assert.match(builder, /<Modal open=\{preview\} onClose=\{\(\) => setPreview\(false\)\} size="2xl"/);
  assert.doesNotMatch(builder, /<Modal open=\{preview\}[^>]*size="xl"/);
});

test("builderCanvasGetsMoreWidth", () => {
  assert.match(builder, /<div className="mx-auto max-w-\[760px\] px-4 py-8">/, "el lienzo crece de 640 a 760 px");
  assert.doesNotMatch(builder, /max-w-\[640px\]/, "ya no limita el lienzo a 640 px");
});

test("dialogSizeKeepsXlAndAddsWider2xlForPreview", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { dialogSize } = await vite.ssrLoadModule("/src/feedback/variants.ts");
    assert.equal(dialogSize({ size: "xl" }), "max-w-[880px]");
    assert.equal(dialogSize({ size: "2xl" }), "max-w-[1040px]");
  } finally {
    await vite.close();
  }
});

test("SSR: publishedFormBodyAndPreview questions get the wider max-w-3xl container", async () => {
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
    value: { getItem: () => null },
  });
  try {
    const [{ FormView }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/public/FormView.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);
    const form = {
      _id: "width-probe",
      slug: "width-probe",
      title: "Formulario de prueba",
      theme: "minimal",
      visibility: "public",
      settings: { primaryColor: "#001ADB", borderRadius: 12, showProgressBar: false },
      questions: [
        { id: "q1", type: "short_text", label: "¿Cómo te llamas?", required: false },
      ],
    };
    for (const preview of [false, true]) {
      const html = renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(FormView, { form, preview }),
        ),
      );
      assert.match(html, /<form[^>]*class="[^"]*max-w-3xl[^"]*"/, `preview=${preview}: el contenedor de preguntas usa max-w-3xl`);
      assert.doesNotMatch(html, /<form[^>]*class="[^"]*max-w-xl[^"]*"/, `preview=${preview}: ya no usa max-w-xl`);
      assert.match(html, /space-y-6/, `preview=${preview}: bloque de preguntas presente`);
    }
    assert.match(formView, /className="mx-auto w-full max-w-3xl px-6 py-12 sm:px-10 lg:px-12"/);
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete globalThis.localStorage;
    await vite.close();
  }
});
