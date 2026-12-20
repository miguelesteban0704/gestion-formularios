import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: en el header del usuario autenticado el ThemeToggle de «Celestial
 * Track» debe dejar espacio real frente al LanguageSwitcher.
 *
 * El botón del header traía el utilitario `w-11` (44px) mientras la pista de la
 * nueva piel mide `--tt-w: 4.75rem` (76px). La pista desbordaba el botón 32px y
 * se solapaba con el selector de idioma, así que añadir sólo un `margin` no
 * cambiaba lo que se veía: el ancho del botón tiene que crecer con la pista.
 *
 * El rail lateral y las pantallas de acceso montan el mismo componente sin este
 * modificador: el spacing arregla el header, no la piel global.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const layout = read("layouts/DashboardLayout.jsx");
const css = read("components/ui/ThemeToggle.css");

const headerToggle = () =>
  (
    layout.match(/<ThemeToggle className=\{cn\(iconButton,[^\n]*?\)[^\n]*\/>/) ?? [""])[0];

test("headerToggleUsesTheSpacingModifier", () => {
  assert.match(headerToggle(), /tt-btn--header/);
  assert.match(headerToggle(), /iconButton/, "the header keeps the standard icon button styles");
});

test("headerModifierGivesTheTrackItsRealWidth", () => {
  const rule = (
    css.match(/\.tt-btn--header\s*\{[^}]*\}/) ?? [""])[0].replace(/\r\n/g, "\n");
  assert.match(rule, /width:\s*auto/, "the 44px w-11 utility must not clip the 76px track");
  assert.match(rule, /margin-inline:\s*\.5rem/, "8px on each side plus the header gap = 16px visible");
  assert.match(css, /--tt-w:\s*4\.75rem/, "the track is the 3-position 4.75rem rail");
});

test("railAndAccesKeepTheirOwnToggle", () => {
  assert.match(
    layout,
    /<ThemeToggle\s+showLabel\s+className="sb-item sb-foot tt-btn--rail"/,
    "the sidebar toggle has its own compact modifier, not the header one",
  );
  assert.doesNotMatch(
    layout,
    /showLabel[^>]*tt-btn--header/,
    "the collapsed rail does not grow to the header width",
  );
});
