import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { MemoryRouter } from "react-router-dom";

/**
 * El diseño de las tarjetas del bento del hero pasa a ser el de `card-surface`
 * en todo el sitio. Una sola definición decide el cristal, los filetes, el
 * halo del cursor, el tilt y la entrada; el bento del hero es un consumidor
 * más y conserva solo su plano interior de relieve.
 *
 * Quedan fuera, sin cambio visual, los cinco bentos del panel del gestor
 * (`.dashboard-nav-card`) y las tarjetas de formularios (`.form-card-lite`,
 * además del marcador explícito `card-surface--plain` en las filas de la
 * entidad que nacen de `Card`). Las filas de «Formularios publicados» sí
 * consumen la superficie compartida. Los desplegables reciben la superficie
 * pero no la entrada, porque ya traen `animate-scale-in`.
 */

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const css = read("src/index.css");
const app = read("src/App.jsx");
const hero = read("src/components/public/HomeHeroSection.jsx");
const card = read("src/components/ui/Card.jsx");
const manager = read("src/components/ui/SpotlightSurfaceManager.jsx");
const tilt = read("src/components/ui/spotlightTilt.js");
const navCard = read("src/components/dashboard/NavCard.jsx");
const formCard = read("src/components/forms/FormCard.jsx");
const publicFormCard = read("src/components/admin/PublicFormCard.jsx");
const rowShell = read("src/components/admin/ListChrome.jsx");
const entityForms = read("src/pages/entity-admin/EntityForms.jsx");

const EXCLUSIONS = [
  ".dashboard-nav-card",
  ".form-card-lite",
  ".card-surface--plain",
  ".card-surface--menu",
];

test("card-surface es la única fuente del tratamiento spotlight", () => {
  assert.match(css, /@utility card-surface\s*\{/);
  assert.match(css, /@keyframes card-spotlight-enter/);
  assert.match(css, /animation:\s*card-spotlight-enter\s*0\.6s/);
  assert.match(css, /--spot-x,\s*50%\)/);
  assert.match(css, /--spot-y,\s*50%\)/);
  assert.match(css, /--spot-rx/);
  assert.match(css, /--spot-ry/);
  assert.match(css, /:is\(:hover,\s*\[data-spotlight="active"\]\)/);
  assert.match(css, /rgb\(5 13 36 \/ 0\.8\)/, "el cristal oscuro del hero llega al tema oscuro");
  assert.match(css, /rgb\(255 255 255 \/ 0\.75\)/, "el cristal claro del hero llega al tema claro");
  for (const selector of EXCLUSIONS) {
    assert.match(css, new RegExp(`:not\\(${selector.replaceAll(".", "\\.")}\\)`));
  }
});

test("el hover spotlight mezcla el azul de marca con blanco y deja un borde blanco", () => {
  const base = ".card-surface:not(.dashboard-nav-card):not(.form-card-lite):not(.card-surface--plain)";
  const blockAt = (selector, from = 0) => {
    const start = css.indexOf(`\n${selector} {`, from);
    assert.notEqual(start, -1, `falta la regla ${selector}`);
    return css.slice(start, css.indexOf("\n}", start));
  };

  const hover = blockAt(`${base}:hover`);
  const border = hover.match(/border-color:\s*([^;]+);/);
  assert.ok(border, "el hover debe fijar explícitamente el color del borde");
  assert.match(
    border[1],
    /color-mix\(in srgb,\s*rgb\(255 255 255\)\s*\d+%,\s*var\(--color-brand-500\)\)/,
  );

  const shadow = hover.match(/box-shadow:\s*([\s\S]*?);/)?.[1] ?? "";
  assert.match(shadow, /color-mix\(in srgb,\s*var\(--color-brand-500\)/);
  assert.match(shadow, /rgb\(255 255 255 \/ 0\.\d+\)/);
  assert.match(shadow, /inset 0 1px 0 rgb\(255 255 255/);

  const darkHover = blockAt(`.dark ${base}:hover`);
  assert.match(
    darkHover.match(/border-color:\s*([^;]+);/)?.[1] ?? "",
    /color-mix\(in srgb,\s*rgb\(255 255 255\)\s*\d+%,\s*var\(--color-brand-500\)\)/,
  );
  assert.match(darkHover, /box-shadow:[\s\S]*?color-mix\(in srgb,\s*var\(--color-brand-500\)[\s\S]*?rgb\(255 255 255/);
});

test("el bento del hero consume la superficie compartida, sin estilo propio ni listeners", () => {
  const spotlightCard = hero.slice(
    hero.indexOf("function SpotlightCard"),
    hero.indexOf("export function HomeHeroSection"),
  );
  assert.match(spotlightCard, /card-surface card-surface--hero/);
  assert.match(spotlightCard, /home-spot-tilt/);
  assert.match(spotlightCard, /translateZ\(20px\)/);
  assert.doesNotMatch(spotlightCard, /onMouseMove/);
  assert.doesNotMatch(spotlightCard, /requestAnimationFrame/);
  assert.doesNotMatch(spotlightCard, /bg-white\/75/);
  assert.doesNotMatch(spotlightCard, /dark:bg-\[#050d24\]\/80/);
  assert.doesNotMatch(spotlightCard, /shadow-\[0_8px_40px/);
  assert.match(css, /\.card-surface--hero\[data-spotlight="active"\] \.home-spot-tilt/);
  // El tilt del hero se consume en el plano interior, no dos veces en la raíz.
  assert.match(
    css,
    /:not\(\.card-surface--hero\):not\(\.card-surface--no-tilt\)\[data-spotlight="active"\] \{\s*transform:\s*perspective\(900px\)/,
  );
});

test("un solo gestor delegado escribe halo y tilt, con guardia de movimiento reducido", () => {
  assert.match(app, /import \{ SpotlightSurfaceManager \}/);
  assert.match(app, /<SpotlightSurfaceManager \/>/);
  assert.match(manager, /document\.addEventListener\("pointermove"/);
  assert.match(manager, /document\.addEventListener\("pointerout"/);
  assert.doesNotMatch(manager, /element\.addEventListener/);
  assert.match(manager, /requestAnimationFrame\(paint\)/);
  assert.match(manager, /cancelAnimationFrame\(frame\)/);
  // El clampi y la altura máxima viven en la decisión pura, no en el gestor.
  assert.match(tilt, /export const MAX_TILT_HEIGHT = 900/);
  assert.match(tilt, /Math\.max\(-3, Math\.min\(3, value\)\)/);
  assert.match(manager, /spotlightTiltFor/);
  assert.match(manager, /prefers-reduced-motion: reduce/);
  assert.match(
    manager,
    /const CARD_SELECTOR =\s*"\.card-surface:not\(\.dashboard-nav-card\):not\(\.form-card-lite\):not\(\.card-surface--plain\)"/,
    "el gestor cubre también los desplegables; solo se excluyen las superficies exentas",
  );
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?card-spotlight/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.home-spot-tilt/);
});

test("los cinco bentos del panel y las tarjetas de formulario quedan intactos", () => {
  assert.match(navCard, /dashboard-nav-card group/);
  assert.match(formCard, /dashboard-nav-card form-card-lite group/);
  assert.match(publicFormCard, /<Card\s+hover\s+/);
  assert.doesNotMatch(publicFormCard, /spotlight=\{false\}/, "las filas de publicados ya no optan out");
  assert.match(rowShell, /spotlight = true/);
  assert.match(rowShell, /spotlight=\{spotlight\}/);
  // La fila de formularios de la entidad también consume la superficie
  // compartida (ya no opta out): ni spotlight={false} ni card-surface--plain.
  assert.match(entityForms, /accent=\{formCardAccent\(form\)\}\s*\n\s*>/);
  assert.doesNotMatch(
    entityForms,
    /spotlight=\{false\}/,
    "la fila de formularios de la entidad ya no opta out del spotlight",
  );
  // EntitySelect pasó a ChronoSelect (desplegable en portal), así que ya no
  // pertenece a las superficies `card-surface--menu`.
  for (const file of ["AdminKit.jsx", "FormFields.jsx", "AccessUrlSelect.jsx"]) {
    assert.match(read(`src/components/admin/${file}`), /card-surface card-surface--menu/);
  }
  assert.match(card, /spotlight = true/);
  assert.match(card, /!spotlight && "card-surface--plain"/);
  assert.match(card, /hover && !spotlight && "hover:-translate-y-0\.5"/);
});

test("Card y la fila de publicados usan la superficie spotlight", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ Card }, { PublicFormCard }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/ui/Card.jsx"),
      vite.ssrLoadModule("/src/components/admin/PublicFormCard.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);
    const spotlight = renderToStaticMarkup(React.createElement(Card, { hover: true }, "tarjeta"));
    const plain = renderToStaticMarkup(
      React.createElement(Card, { hover: true, spotlight: false }, "formulario"),
    );

    assert.match(spotlight, /class="card-surface[^"]*"/);
    assert.doesNotMatch(spotlight, /card-surface--plain/);
    assert.doesNotMatch(spotlight, /hover:-translate-y-0\.5/);
    assert.match(plain, /card-surface--plain/);
    assert.match(plain, /hover:-translate-y-0\.5/, "la exención conserva su hover anterior");

    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key) => (key === "formly_language" ? "es" : null) },
    });
    try {
      const published = renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(
            MemoryRouter,
            null,
            React.createElement(PublicFormCard, {
              form: {
                _id: "abc123def456",
                title: "Encuesta de prueba",
                createdAt: "2026-12-01T10:00:00.000Z",
                updatedAt: "2026-12-10T10:00:00.000Z",
                ownerName: "Ana Pérez",
                entityName: "Entidad X",
                visibility: "public",
              },
              responses: "3",
              views: "10",
            }),
          ),
        ),
      );
      assert.match(published, /class="card-surface[^"]*"/, "la fila de publicados usa la superficie del hero");
      assert.doesNotMatch(published, /card-surface--plain/);
      assert.doesNotMatch(published, /hover:-translate-y-0\.5/, "no recupera el hover antiguo");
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

test("la vista compacta marca su panel para no inclinarse; la espaciada sigue igual", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const { ListSection } = await vite.ssrLoadModule("/src/components/admin/ListChrome.jsx");
    const render = (density, rows) =>
      renderToStaticMarkup(
        React.createElement(ListSection, {
          title: "Formularios publicados",
          countText: "3 resultados",
          density,
          onDensity: () => {},
          rows,
          renderRow: (row) => React.createElement("li", { key: row }, row),
          empty: { title: "Sin resultados" },
        }),
      );

    const compact = render("b", ["uno", "dos"]);
    const compactEmpty = render("b", []);
    const spaced = render("a", ["uno", "dos"]);

    assert.match(compact, /class="card-surface overflow-visible card-surface--no-tilt"/);
    assert.match(compactEmpty, /class="card-surface overflow-hidden card-surface--no-tilt"/);
    assert.match(compact, /<ul class="relative z-10 divide-y/);
    assert.doesNotMatch(spaced, /card-surface--no-tilt/, "la vista espaciada conserva su tilt");
  } finally {
    await vite.close();
  }
});

test("el marcador compacto quita solo el tilt: halo y hover siguen; la entrada general con tilt no cambia", () => {
  const tiltRule = /:not\(\.card-surface--no-tilt\)\[data-spotlight="active"\] \{\s*transform:\s*perspective\(900px\)/;
  assert.match(css, tiltRule, "la regla de inclinación excluye el panel compacto");
  assert.doesNotMatch(
    css,
    /\.card-surface:not\(\.dashboard-nav-card\):not\(\.form-card-lite\):not\(\.card-surface--plain\):not\(\.card-surface--hero\)\[data-spotlight="active"\]/,
    "ya no existe una regla de tilt que alcance la tabla compacta",
  );
  // El marcador no se cuela en el gestor: el halo sigue necesitando sus variables.
  assert.doesNotMatch(manager, /card-surface--no-tilt/);
  // El resto del tratamiento spotlight no se toca.
  assert.match(
    css,
    /\.card-surface:not\(\.dashboard-nav-card\):not\(\.form-card-lite\):not\(\.card-surface--plain\):is\(:hover,\s*\[data-spotlight="active"\]\)::before/,
    "el halo sigue encendiéndose en la tabla compacta",
  );
  assert.match(
    css,
    /\.card-surface:not\(\.dashboard-nav-card\):not\(\.form-card-lite\):not\(\.card-surface--plain\):not\(\.card-surface--menu\):not\(\.card-surface--no-tilt\) \{\s*animation:\s*card-spotlight-enter/,
    "la entrada general (con tilt) sigue igual",
  );
  assert.match(css, /\.card-surface[^{}]*:hover \{\s*translate:\s*0 -4px/, "la elevación sigue igual");
});
