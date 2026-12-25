import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

/*
 * Las ranuras de soltado superior/inferior del lienzo del builder son
 * componentes a nivel de módulo: al migrar sus textos al LanguageContext,
 * deben resolver `t` con su propio `useLanguage()` (no existe `t` en su ámbito).
 * De lo contrario, al arrastrar campos sobre un formulario con preguntas
 * revienta con `ReferenceError: t is not defined`.
 */

test("DropSlot rendering localized top/bottom and over states does not throw", async () => {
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
    value: { getItem: (key) => (key === "formly_language" ? globalThis.__qaLang : null) },
  });

  try {
    const [{ DropSlot }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/pages/Builder.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);

    const render = (lang, side, isOver) => {
      globalThis.__qaLang = lang;
      return renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(DropSlot, {
            innerRef: () => {},
            side,
            isOver,
            isDragging: true,
          })
        )
      );
    };

    assert.match(render("es", "top", false), /Arrastra aquí para colocar al inicio/);
    assert.match(render("es", "bottom", false), /Arrastra aquí para colocar al final/);
    assert.match(render("es", "top", true), /Suelta aquí — al inicio/);
    assert.match(render("es", "top", true), /Se insertará como primer campo/);
    assert.match(render("es", "bottom", true), /Suelta aquí — al final/);
    assert.match(render("es", "bottom", true), /Se añadirá después del último campo/);

    assert.match(render("en", "top", false), /Drag here to place at the beginning/);
    assert.match(render("en", "bottom", true), /Drop here — at the end/);
    assert.match(render("en", "bottom", true), /It will be added after the last field/);
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, "localStorage", previousStorage);
    } else {
      delete globalThis.localStorage;
    }
    delete globalThis.__qaLang;
    await vite.close();
  }
});
