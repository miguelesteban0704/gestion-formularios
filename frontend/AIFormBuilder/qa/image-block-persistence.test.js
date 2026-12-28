import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const uploader = read("src/components/builder/ImageUpload.jsx");
const fieldSettings = read("src/components/builder/FieldSettings.jsx");
const sortableField = read("src/components/builder/SortableField.jsx");
const builder = read("src/pages/Builder.jsx");
const services = read("src/services/index.js");
const viteConfig = read("vite.config.js");
const langSrc = read("src/contexts/LanguageContext.jsx");

test("imagen desde PC nunca produce una URL blob: ni awaits la subida persistente", () => {
  assert.doesNotMatch(uploader, /URL\.createObjectURL/, "no se debe guardar un blob: efímero de sesión");
  assert.match(uploader, /await onUpload\?\./, "el uploader espera a que la subida persista");
  assert.match(uploader, /busy|uploading/, "muestra estado mientras sube");
  assert.match(fieldSettings, /formApi\.uploadImage\(/, "el panel sube el archivo al backend");
  assert.match(fieldSettings, /formId/, "el panel conoce el formulario dueño");
  assert.doesNotMatch(
    fieldSettings,
    /onUpload=\(\{ previewUrl \}\) => set\(\{ content: previewUrl \}\)/,
    "no guarda el previewUrl del archivo como content",
  );
  assert.match(builder, /formId=\{form\._id\}/, "el builder pasa el id del formulario al lienzo");
  assert.match(sortableField, /formId=\{formId\}/, "la tarjeta reenvía formId a la configuración");
  assert.match(services, /uploadImage:\s*\(id, questionId, file\)/);
  assert.match(services, /body\.append\("image", file\)/);
  assert.match(services, /\/forms\/\$\{id\}\/image/);
});

test("el proxy de Vite sirve /form-images y el LanguageContext localiza los estados de subida", () => {
  assert.match(viteConfig, /"\/form-images":\s*\{\s*target:/);
  assert.match(viteConfig, /req\.url\.startsWith\("\/form-images"\)/);
  for (const key of ["imageUploading", "imageUploadError", "imageUploadSize", "imageUploadType"]) {
    assert.match(langSrc, new RegExp(`^\\s*${key}:\\s*"[^"]+"`, "m"), `falta ${key}`);
    assert.equal((langSrc.match(new RegExp(`^\\s*${key}:\\s*"`, "gm")) || []).length, 2, `${key} debe estar en es y en`);
  }
});

test("FieldRenderer pinta la URL durable y no un blob: heredado", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
  });

  try {
    const { FieldRenderer } = await vite.ssrLoadModule("/src/components/public/FieldRenderer.jsx");
    const durable = "/form-images/6e385c94-cd35-45e8-9146-2ec3085c14ec/q_my3llso9_7898.png?v=1790000000000";
    const html = renderToStaticMarkup(
      React.createElement(FieldRenderer, {
        field: { id: "q_img", type: "image", label: "Bloque de imagen", content: durable },
        language: "es",
      }),
    );
    assert.match(html, /<img[^>]+src="\/form-images\//);
    assert.doesNotMatch(html, /blob:/);

    const stale = renderToStaticMarkup(
      React.createElement(FieldRenderer, {
        field: { id: "q_img", type: "image", label: "Bloque de imagen", content: "blob:https://localhost:5173/4e00ae9a" },
        language: "es",
      }),
    );
    assert.doesNotMatch(stale, /<img\b/, "un blob: heredado no debe pintar una imagen rota");
  } finally {
    await vite.close();
  }
});
