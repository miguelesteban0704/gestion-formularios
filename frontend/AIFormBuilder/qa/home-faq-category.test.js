import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

async function render(lang) {
  const vite = await createServer({
    root,
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "formly_language" ? lang : null) },
  });

  try {
    const [{ HomeFaq }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/public/HomeSections.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);
    return renderToStaticMarkup(React.createElement(LanguageProvider, null, React.createElement(HomeFaq)));
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, "localStorage", previousStorage);
    } else {
      delete globalThis.localStorage;
    }
    await vite.close();
  }
}

test("homeFaqRendersAllCategoriesAndQuestionsInSpanish", async () => {
  const html = await render("es");

  for (const cat of [
    "Participación y acceso",
    "Completado y envío",
    "Privacidad y uso de la información",
    "Ayuda y soporte",
  ]) {
    assert.match(html, new RegExp(cat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), `category "${cat}" present`);
  }

  const esQuestions = [
    "¿Necesito una cuenta para responder?",
    "¿Mis respuestas son anónimas?",
    "¿Cómo distingo una encuesta pública de una privada?",
    "¿Puedo buscar una encuesta concreta?",
    "¿Tiene algún costo responder una encuesta?",
    "¿Puedo responder una encuesta desde el teléfono o la computadora?",
    "¿Qué hago si una encuesta no está disponible o ya cerró?",
    "¿Cuánto tiempo me toma responder o puedo pausarlo?",
    "¿Cómo sé que mi participación quedó registrada?",
    "¿Puedo corregir o retirar una respuesta después de enviarla?",
    "¿Quién puede ver los resultados de la encuesta?",
    "¿Cómo se resguarda la información que comparto?",
    "¿Dónde puedo reportar un error técnico durante el llenado?",
  ];
  for (const q of esQuestions) {
    assert.ok(html.includes(q), `missing question: ${q}`);
  }
  assert.match(html, /13 respuestas/, "count shows 13");
});

test("homeFaqRendersAllCategoriesAndQuestionsInEnglish", async () => {
  const html = await render("en");

  for (const cat of [
    "Participation and access",
    "Completion and submission",
    "Privacy and use of information",
    "Help and support",
  ]) {
    assert.match(html, new RegExp(cat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), `category "${cat}" present`);
  }

  const enQuestions = [
    "Do I need an account to answer?",
    "Are my answers anonymous?",
    "How do I tell a public survey from a private one?",
    "Can I look for a specific survey?",
    "Is there any cost to answer a survey?",
    "Can I answer a survey from a phone or a computer?",
    "What should I do if a survey is unavailable or has already closed?",
    "How long does it take to answer, or can I pause?",
    "How can I tell that my participation was recorded?",
    "Can I correct or withdraw an answer after submitting?",
    "Who can see the survey results?",
    "How is the information I share protected?",
    "Where can I report a technical error while filling out the form?",
  ];
  for (const q of enQuestions) {
    assert.ok(html.includes(q), `missing question: ${q}`);
  }
  assert.match(html, /13 answers/, "count shows 13");
});