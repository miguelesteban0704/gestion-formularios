import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: el tooltip cristal de las `StatCard` con tooltip (Respuestas,
 * Vistas totales, Tasa de conversión y Publicados en el panel):
 *  1. No scrollea por dentro: sin `max-h` ni `overflow-{x,y}-auto` en la caja;
 *     la altura la manda el contenido. Antes `max-h-[…] + overflow-y-auto`
 *     (que además fuerza `overflow-x: auto`) enseñaba las dos barras.
 *  2. No se abre con el hover de la tarjeta (`group-hover`/`group-focus-within`
 *     fuera), sino solo cuando el ratón o el foco están sobre el icono `Info`
 *     (la "i" en un círculo), que abre el tooltip vía `open` y enseña el
 *     cursor de ayuda (`cursor-help`, el interrogante).
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const cardJsx = read("components/ui/Card.jsx");
const statTooltip = cardJsx.match(/export function StatTooltip[\s\S]*?\n\}/)?.[0] ?? "";
const statCard = cardJsx.match(/export function StatCard[\s\S]*?\n\}/)?.[0] ?? "";

test("statTooltipBoxNeverScrollsInside", () => {
  assert.ok(statTooltip, "StatTooltip exists in Card.jsx");
  assert.doesNotMatch(statTooltip, /overflow-(?:x|y)-auto/, "no internal scrollbars on either axis");
  assert.doesNotMatch(statTooltip, /max-h-\[/, "no max-height cap that would need scrolling");
});

test("statTooltipOpensFromTheOpenPropNotTheCardHover", () => {
  assert.match(
    statTooltip,
    /export function StatTooltip\(\{ tooltip, open = false \}\)/,
    "StatTooltip is driven by the open prop",
  );
  assert.doesNotMatch(
    statTooltip,
    /group-hover:|group-focus-within:/,
    "the whole-card hover no longer opens the tooltip",
  );
  assert.match(
    statTooltip,
    /open\s*\?\s*"visible translate-y-0 opacity-100 sm:translate-y-0"/,
    "open settles the box visible",
  );
});

test("statCardInfoIconIsTheOnlyTriggerAndShowsTheHelpCursor", () => {
  assert.ok(statCard, "StatCard exists in Card.jsx");
  assert.match(statCard, /<Info className="h-3\.5 w-3\.5" \/>/, "the trigger is the circled-i icon");
  assert.match(statCard, /cursor-help/, "the icon shows the question-mark help cursor");
  assert.match(statCard, /onMouseEnter=\{\(\) => setTipOpen\(true\)\}/, "hovering the icon opens");
  assert.match(statCard, /onMouseLeave=\{\(\) => setTipOpen\(false\)\}/, "leaving the icon closes");
  assert.match(statCard, /onFocus=\{\(\) => setTipOpen\(true\)\}/, "focusing the icon opens (keyboard)");
  assert.match(statCard, /onBlur=\{\(\) => setTipOpen\(false\)\}/, "blurring the icon closes");
  assert.match(
    statCard,
    /<StatTooltip tooltip=\{tooltip\} open=\{tipOpen\} \/>/,
    "the icon state drives the tooltip",
  );
});
