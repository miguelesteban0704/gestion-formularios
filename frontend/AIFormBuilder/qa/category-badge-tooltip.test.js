import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: el badge de Visibilidad (`.cat-badge`) ya no enseña su caja negra
 * interior (`.cat-tip`, `rgba(16, 18, 24, …)`): el texto de ayuda lo muestra
 * el `Tooltip` de portal del sistema —el mismo cristal `cr-tooltip` de las
 * estadísticas— con el MISMO texto de siempre (`publicTip`/`linkOnlyTip`/
 * `privateTip` según la variante). La píldora conserva su lenguaje, su foco
 * y su `aria-label`; solo cambia quién pinta el tooltip.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const categoryBadge = read("components/ui/CategoryBadge.jsx");
const indexCss = read("index.css");

test("categoryBadgeShowsItsTipWithTheSystemCrystalTooltip", () => {
  assert.match(
    categoryBadge,
    /import \{ Tooltip \} from "\.\/Tooltip\.jsx";/,
    "the badge uses the system portal tooltip",
  );
  assert.match(
    categoryBadge,
    /<Tooltip content=\{tip\} side="bottom" maxWidth=\{260\}/,
    "the same tip text goes into the crystal tooltip, below the badge",
  );
  assert.doesNotMatch(categoryBadge, /className="cat-tip"/, "the old inner black box is gone from the markup");
  assert.doesNotMatch(categoryBadge, /data-tip=/, "the dead data-tip attribute is gone");
});

test("categoryBadgeKeepsTheSameTipTextPerVariant", () => {
  assert.match(categoryBadge, /const tip = rt\(variant\.tip\);/, "the tip still resolves per variant");
  assert.match(categoryBadge, /public:\s*\{[^}]*tip: "publicTip"/, "public keeps publicTip");
  assert.match(categoryBadge, /unlisted:\s*\{[^}]*tip: "linkOnlyTip"/, "unlisted keeps linkOnlyTip");
  assert.match(categoryBadge, /private:\s*\{[^}]*tip: "privateTip"/, "private keeps privateTip");
  assert.match(categoryBadge, /tabIndex=\{0\}/, "the badge stays focusable (keyboard gets the tooltip too)");
  assert.match(
    categoryBadge,
    /aria-label=\{`\$\{rt\("category"\)\}: \$\{label\}`\}/,
    "the accessible name is unchanged",
  );
});

test("theBlackCatTipBoxIsGoneFromTheLiveStylesheet", () => {
  assert.doesNotMatch(indexCss, /\.cat-tip\s*\{/, "no .cat-tip rule remains");
  assert.doesNotMatch(
    indexCss,
    /\.cat-badge:(?:hover|focus-visible) \.cat-tip/,
    "no hover/focus rule resurrects the old box",
  );
  assert.doesNotMatch(indexCss, /rgba\(16, 18, 24/, "the black tooltip background is gone");
  assert.match(indexCss, /\.cat-badge \{/, "the pill itself keeps its styles");
});
