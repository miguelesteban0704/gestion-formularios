import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const slice = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));

// ── El diseño: negro/blanco premium, hermano del cristal pero distinto ──

test("el tooltip negro es fondo oscuro con letra blanca y acabado propio", () => {
  const css = read("../src/components/ui/black-tip.css");
  assert.match(css, /\.bk-tip\s*\{/);
  assert.match(css, /color:\s*#fff/);
  assert.match(css, /linear-gradient\(180deg,\s*#26262d/);
  assert.match(css, /\.bk-tip-arrow/);
  assert.match(css, /\.bk-tip-shine/);
  assert.match(css, /backdrop-filter:\s*blur\(14px\)/);
  // Entrada corta de ease-out fuerte y barrido único, sin scale(0).
  assert.match(css, /bk-tip-in 180ms cubic-bezier\(0\.23, 1, 0\.32, 1\)/);
  assert.doesNotMatch(css, /scale\(0\)\s*[,)]/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test("BlackTip no reutiliza el cristal de los KPI ni lo modifica", () => {
  const tip = read("../src/components/ui/BlackTip.jsx");
  assert.match(tip, /bk-tip/);
  assert.match(tip, /createPortal/);
  assert.doesNotMatch(tip, /crystal\.css|cn\("[^"]*cr-tooltip/);
  // El tooltip premium de las tarjetas KPI sigue siendo el de cristal.
  const kpi = read("../src/components/analytics/KpiCard.jsx");
  assert.match(kpi, /from "\.\.\/ui\/Tooltip\.jsx"|from "\.\.\/\.\.\/components\/ui\/Tooltip\.jsx"|Tooltip\.jsx/);
  assert.match(read("../src/components/ui/Tooltip.jsx"), /cr-tooltip/);
  assert.match(read("../src/components/ui/crystal.css"), /\.cr-tooltip\s*\{/);
});

// ── El gestor global: ningún `title` suelto vuelve a pintar el nativo ──

test("el gestor global suprime el nativo, muestra el negro y lo restaura", () => {
  const mgr = read("../src/components/ui/BlackTipManager.jsx");
  assert.match(mgr, /removeAttribute\("title"\)/);
  assert.match(mgr, /setAttribute\("title", currentText\)/);
  assert.match(mgr, /textContent = currentText/);
  assert.match(mgr, /data-bk-anchor/);
  assert.match(mgr, /bk-tip--in/);
  assert.match(mgr, /addEventListener\("scroll", hide, true\)/);
  assert.match(mgr, /root\.remove\(\)/);
  assert.match(read("../src/App.jsx"), /<BlackTipManager\s*\/>/);
});

// ── Las piezas compartidas ya no llevan `title` nativo ──────────────────

test("botones de icono, pills y badges usan BlackTip en vez de title", () => {
  const adminKit = read("../src/components/admin/AdminKit.jsx");
  assert.match(adminKit, /BlackTip/);
  assert.doesNotMatch(slice(adminKit, "function RowAction", "Estado vacío"), /title=\{label\}/);

  const listChrome = read("../src/components/admin/ListChrome.jsx");
  assert.doesNotMatch(slice(listChrome, "function IconPill", "\n}"), /\btitle=\{title\}/);
  assert.doesNotMatch(listChrome, /title=\{densityATitle\}|title=\{opt\.hint\}/);

  const formCard = read("../src/components/forms/FormCard.jsx");
  assert.doesNotMatch(formCard, /title=\{t\("responses"\)\}/);
  assert.doesNotMatch(formCard, /title=\{t\("views"\)/);

  const builder = read("../src/pages/Builder.jsx");
  assert.doesNotMatch(builder, /title=\{`\$?\{?t\("undo"\)/);
  assert.match(builder, /BlackTip label=\{`\$\{t\("undo"\)\} \(Ctrl\+Z\)`\}/);

  const fab = read("../src/components/ui/FabSpeedDial.tsx");
  assert.doesNotMatch(fab, /title=\{label\}/);

  const accent = read("../src/components/settings/AccentPicker.jsx");
  assert.doesNotMatch(accent, /title=\{t\(ACCENT_PRESET_KEYS/);

  const inbox = read("../src/pages/Inbox.jsx");
  assert.doesNotMatch(inbox, /title=\{t\("idpVerified"\)\}/);

  const audit = read("../src/pages/admin/Audit.jsx");
  assert.doesNotMatch(slice(audit, "function CopyBtn", "Texto relativo"), /title=\{label\}/);
});
