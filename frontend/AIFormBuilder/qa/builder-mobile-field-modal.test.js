import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

/*
 * La columna izquierda de «Añadir campos» sigue siendo la de siempre en
 * escritorio. En móvil, donde esa columna no se pinta, un botón abre la MISMA
 * paleta dentro del modal de cristal del sistema: mismos grupos, mismos campos
 * y misma acción de añadir. El diálogo solo se alcanza desde controles
 * `lg:hidden` y se cierra si la ventana pasa a escritorio.
 */

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const builder = read("src/pages/Builder.jsx");
const palette = read("src/components/builder/FieldPalette.jsx");
const lang = read("src/contexts/LanguageContext.jsx");

const modalBlock = () => {
  const start = builder.indexOf("{/* Mobile-only field picker");
  assert.notEqual(start, -1, "existe el modal de campos");
  return builder.slice(start, builder.indexOf("{/* Floating preview", start));
};

test("el botón móvil abre el diálogo; el aside de escritorio queda intacto", () => {
  assert.match(builder, /const \[paletteOpen, setPaletteOpen\] = useState\(false\)/);
  assert.match(builder, /<div className="mb-4 lg:hidden">/);
  assert.match(builder, /onClick=\{\(\) => setPaletteOpen\(true\)\}\s+className="mt-2 w-full"/);
  // La columna izquierda se mantiene tal cual, con su paleta draggable.
  assert.match(builder, /<aside className="hidden w-\[320px\][\s\S]*?lg:flex">/);
  assert.match(builder, /<FieldPalette onAdd=\{\(type\) => addField\(type\)\} \/>/);
  // El estado vacío ofrece el diálogo en móvil y sigue añadiendo texto en escritorio.
  assert.match(builder, /<Button onClick=\{\(\) => setPaletteOpen\(true\)\} className="lg:hidden">/);
  assert.match(builder, /<Button onClick=\{\(\) => addField\("short_text"\)\} className="hidden lg:inline-flex">/);
});

test("el diálogo reutiliza Modal y la paleta, y cierra al añadir un campo", () => {
  const modal = modalBlock();
  assert.match(modal, /<Modal\s+open=\{paletteOpen\}/);
  assert.match(modal, /onClose=\{\(\) => setPaletteOpen\(false\)\}/);
  assert.match(modal, /title=\{t\("addFields"\)\}/);
  assert.match(modal, /description=\{t\("addFieldsHint"\)\}/);
  assert.match(modal, /<FieldPalette draggable=\{false\} onAdd=\{addFieldFromPalette\} \/>/);
  assert.match(builder, /addField\(type\);\s*setPaletteOpen\(false\);\s*setTab\("build"\)/);
  // Salvaguarda si el viewport crece con el diálogo abierto.
  assert.match(builder, /window\.matchMedia\("\(min-width: 1024px\)"\)/);
  assert.match(builder, /if \(e\.matches\) setPaletteOpen\(false\)/);
});

test("las dos variantes de la paleta son la misma fila y los mismos campos", () => {
  assert.match(palette, /export function FieldPalette\(\{ onAdd, draggable = true \}\)/);
  assert.match(palette, /const Item = draggable \? PaletteItem : StaticPaletteItem;/);
  const staticItem = palette.slice(
    palette.indexOf("function StaticPaletteItem"),
    palette.indexOf("export function FieldPalette")
  );
  assert.match(staticItem, /<PaletteButton/);
  assert.match(staticItem, /label=\{fieldLabel\(type, language, t\)\}/);
  assert.doesNotMatch(staticItem, /useDraggable/, "el modal no registra draggables duplicados");
  assert.match(palette, /!FIELD_DEFS\[type\]\.hidden/, "los tipos legados siguen fuera de la paleta");
});

test("el texto del diálogo sale del LanguageContext en ambos idiomas", () => {
  assert.match(lang, /addFieldsHint: "Tap a field to add it to your form\."/);
  assert.match(lang, /addFieldsHint: "Toca un campo para añadirlo al formulario\."/);
});

test("SSR: la paleta del modal pinta todos los campos del menú sin listeners de drag", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ FieldPalette }, { LanguageProvider }, { FIELD_DEFS, FIELD_GROUPS }] = await Promise.all([
      vite.ssrLoadModule("/src/components/builder/FieldPalette.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
      vite.ssrLoadModule("/src/lib/fieldTypes.js"),
    ]);

    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key) => (key === "formly_language" ? "es" : null) },
    });
    try {
      const html = renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(FieldPalette, { onAdd: () => {}, draggable: false })
        )
      );
      const visible = Object.keys(FIELD_DEFS).filter(
        (type) => FIELD_GROUPS.some((g) => g.id === FIELD_DEFS[type].group) && !FIELD_DEFS[type].hidden
      );
      assert.equal((html.match(/class="fp-item/g) || []).length, visible.length);
      for (const title of ["Entradas", "Opciones", "Avanzados", "Diseño"]) {
        assert.match(html, new RegExp(title), `el grupo «${title}» está en el modal`);
      }
      assert.match(html, /Texto corto/);
      assert.match(html, /Matriz de opciones/);
      assert.match(html, /Clasificación por Escala/);
      assert.match(html, /Bloque de imagen \(subir desde PC\)/);
      assert.doesNotMatch(html, /aria-roledescription/, "no hay activadores de drag en el modal");
      assert.doesNotMatch(html, /Time Picker|Rating/, "los tipos ocultos no se ofrecen");
    } finally {
      if (previousStorage) {
        Object.defineProperty(globalThis, "localStorage", previousStorage);
      } else {
        delete globalThis.localStorage;
      }
    }
  } finally {
    await vite.close();
  }
});
