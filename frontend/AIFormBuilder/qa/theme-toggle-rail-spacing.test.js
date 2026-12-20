import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato del ThemeToggle en el rail flotante del panel:
 *
 * 1) El pie del rail se separa del borde inferior igual que la marca
 *    («Gestión de Formularios») del superior: 12px de padding/margin + 1px de
 *    borde = 13px medidos en ambos lados. Antes sobraban 100px de padding.
 * 2) Recogido se ve como un único círculo perfecto del mismo estilo (medallón
 *    del modo con su icono sol/luna/monitor centrado), no como una pista de
 *    4.75rem desbordando la columna de 46px. Al expandir el rail (hover/foco)
 *    vuelve la pista completa del header, sin montar un segundo componente.
 * 3) El envoltorio del icono del menú (.sb-icon, 48px) se ajusta al medallón
 *    (44px recogido, 29.6px en la pista): sin ese ajuste el icono salía 2px /
 *    9.2px a la derecha del centro del círculo dorado.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const layout = read("layouts/DashboardLayout.jsx");
const indexCss = read("index.css");
const toggleCss = read("components/ui/ThemeToggle.css");

const railToggle = () =>
  (layout.match(/<ThemeToggle\s+showLabel\s+className="[^"]*"/) ?? [""])[0];

const rule = (css, selector) =>
  (css.match(new RegExp(`(?:^|\\n)${selector}\\s*\\{[^}]*\\}`)) ?? [""])[0].replace(/\r\n/g, "\n");

test("railToggleCarriesTheCompactModifier", () => {
  assert.match(railToggle(), /sb-item sb-foot tt-btn--rail/);
  assert.match(railToggle(), /showLabel/, "the expanded rail still offers the readable label");
});

test("railFooterHasTheSameBottomGapAsTheBrandHasOnTop", () => {
  assert.match(rule(indexCss, "\\.sb"), /padding:\s*12px 12px 0 12px/);
  assert.match(rule(indexCss, "\\.sb-foot"), /margin-bottom:\s*12px/);
  assert.doesNotMatch(rule(indexCss, "\\.sb"), /padding:\s*12px 12px 100px/);
});

test("collapsedRailShowsOnePerfectCircleNotTheWideTrack", () => {
  const collapsed = ".sb:not\\(:hover\\):not\\(:has\\(:focus-visible\\)\\) \\.tt-btn--rail \\.tt-track";
  assert.match(rule(toggleCss, collapsed), /width:\s*36px/);
  assert.match(rule(toggleCss, collapsed), /height:\s*36px/);
  assert.match(rule(toggleCss, collapsed), /border-radius:\s*50%/, "a perfect circle, not a 16px squircle");
  const thumb = rule(
    toggleCss,
    ".sb:not\\(:hover\\):not\\(:has\\(:focus-visible\\)\\) \\.tt-btn--rail\\[data-mode\\] \\.tt-thumb",
  );
  assert.match(thumb, /width:\s*36px/);
  assert.match(thumb, /height:\s*36px/);
  assert.match(thumb, /border-radius:\s*50%/);
  assert.match(thumb, /transform:\s*none/, "the mode thumb stays centred instead of sliding along a track");
  assert.match(
    rule(toggleCss, ".sb:not\\(:hover\\):not\\(:has\\(:focus-visible\\)\\) \\.tt-btn--rail \\.tt-sky"),
    /display:\s*none/,
  );
});

test("railIconWrapperFitsTheMedallionSoTheIconStaysCentered", () => {
  assert.match(rule(toggleCss, "\\.tt-btn--rail \\.tt-thumb \\.sb-icon"), /width:\s*100%/);
  assert.match(rule(toggleCss, "\\.tt-btn--rail \\.tt-thumb \\.sb-icon"), /height:\s*100%/);
  assert.match(
    rule(toggleCss, "\\.tt-btn--rail \\.tt-track"),
    /border-radius 0\.4s/,
    "the square-to-pill radius change animates with the rail",
  );
});

test("expandedRailRestoresTheHeaderTrack", () => {
  assert.match(rule(toggleCss, "\\.tt-track"), /width:\s*var\(--tt-w\)/);
  assert.match(rule(toggleCss, "\\.tt-thumb"), /transform:\s*translateX\(var\(--tt-x\)\)/);
  assert.match(indexCss, /\.sb:hover \.sb-foot \.sb-label,/);
  assert.match(
    indexCss,
    /\.sb:has\(:focus-visible\) \.sb-foot \.sb-label \{\s*display: block/,
    "only keyboard focus expands the rail; a mouse click must not leave the header shape",
  );
});

test("aMouseClickCannotLeaveTheRailToggleInItsHeaderShape", () => {
  assert.doesNotMatch(toggleCss, /\.sb:not\([^)]*:focus-within\)/);
  assert.doesNotMatch(indexCss, /\.sb:focus-within \.sb-foot \.sb-label/);
});

test("theMedallionReturnsToOneIconSmoothlyEvenDuringTheThemeFlip", () => {
  const foot = rule(indexCss, "\\.sb-foot");
  assert.match(foot, /height 0\.4s var\(--sb-ease\)/);
  assert.match(foot, /border-radius 0\.4s var\(--sb-ease\)/);
  assert.match(rule(toggleCss, "\\.tt-btn--rail \\.tt-track"), /width 0\.4s/);
  assert.match(rule(toggleCss, "\\.tt-btn--rail \\.tt-thumb"), /height 0\.4s/);

  const flip = (toggleCss.match(/html\.theme-switching \.sb[^@]*?\n\}/) ?? [""])[0];
  for (const selector of [
    "html.theme-switching .sb .sb-foot",
    "html.theme-switching .sb .tt-btn--rail .tt-track",
    "html.theme-switching .sb .tt-btn--rail .tt-thumb",
  ]) {
    assert.ok(flip.includes(selector), `${selector} keeps its geometry transition`);
  }
  assert.match(flip, /width 0\.4s/);
  assert.match(flip, /height 0\.4s/);
  assert.match(flip, /border-radius 0\.4s/);
  assert.match(flip, /transform 450ms/);
  assert.match(flip, /transition:[\s\S]*\) !important;/, "one !important at the end of the declaration");
  assert.doesNotMatch(flip, /background|box-shadow|color:/, "only geometry animates during the flip");

  const reduced = toggleCss.slice(toggleCss.indexOf("@media (prefers-reduced-motion"));
  assert.match(reduced, /html\.theme-switching \.sb[\s\S]*transition-duration: \.01ms !important/);
});
