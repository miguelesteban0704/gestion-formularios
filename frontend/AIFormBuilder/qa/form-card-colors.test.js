import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: el color de la tarjeta de un formulario es el del `NavCard` del
 * panel que representa su caso, y se deriva al pintar desde `status` +
 * `creationSource` (nunca se guarda), así que lo cumplen los formularios ya
 * creados y los que se creen a partir de ahora:
 *  - borrador → `accents.teal` (`var(--accent-teal)`, #2f9e8a), el «Borradores»;
 *  - publicado desde plantilla → `accents.gold` (`var(--accent-gold)`,
 *    #bfa23a), el «Plantillas»;
 *  - publicado sin plantilla (desde cero: `blank`, `ai` o sin origen) →
 *    `accents.blue` (`var(--accent-blue)`, #6f86c9), el «Publicados».
 * La regla vive una sola vez en `formCardAccent` y la aplican las tres
 * superficies que muestran formularios: `FormCard`, `PublicFormCard` y las
 * filas de `EntityForms` (vía el `accent` de `RowShell`).
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const helper = read("lib/formCardAccent.js");
const formCard = read("components/forms/FormCard.jsx");
const publicFormCard = read("components/admin/PublicFormCard.jsx");
const listChrome = read("components/admin/ListChrome.jsx");
const entityForms = read("pages/entity-admin/EntityForms.jsx");

test("formCardAccentMapsStatusAndOriginToTheNavCardColors", () => {
  assert.match(helper, /import \{ accents \} from "@\/shared\/styles\/tokens";/, "the helper reads the bento accents from the shared tokens");
  assert.match(
    helper,
    /if \(form\?\.status === "draft"\) return accents\.teal;/,
    "drafts take the NavCard draft teal",
  );
  assert.match(
    helper,
    /if \(form\?\.status === "published"\) \{\s*return form\?\.creationSource === "template" \? accents\.gold : accents\.blue;/,
    "published forms split by origin: template gold, from-scratch blue",
  );
  assert.match(helper, /return fallback;/, "an unknown status keeps the surface fallback");
});

test("formCardPaintsByStatusAndOrigin", () => {
  assert.match(
    formCard,
    /import \{ formCardAccent \} from "\.\.\/\.\.\/lib\/formCardAccent\.js";/,
    "FormCard uses the shared helper",
  );
  assert.match(
    formCard,
    /const accent = formCardAccent\(form, strip\.color\);/,
    "FormCard derives its accent from status and origin",
  );
  assert.doesNotMatch(
    formCard,
    /form\.status === "draft" \? accents\.teal/,
    "no surface re-implements the draft rule by hand",
  );
  // El resto de usos del acento (superficie, cabecera y abanico) salen de esa
  // misma constante, así que la tarjeta se tiñe entera y no solo el borde.
  assert.match(formCard, /"--card-accent": accent/, "the card surface accent follows the rule");
  assert.match(formCard, /hexToRgba\(accent, 0\.17\)/, "the header gradient follows the rule");
  assert.match(formCard, /<CardDecor variant=\{strip\.decor\} color=\{accent\}/, "the decor fan follows the rule");
});

test("publicFormCardPaintsByStatusAndOrigin", () => {
  assert.match(
    publicFormCard,
    /const accent = formCardAccent\(form, STRIP\[index % STRIP\.length\]\.color\);/,
    "PublicFormCard derives its accent from status and origin",
  );
  assert.match(publicFormCard, /"--card-accent": accent/, "the card surface accent follows the rule");
});

test("entityFormRowsPaintByStatusAndOrigin", () => {
  assert.match(
    entityForms,
    /accent=\{formCardAccent\(form\)\}/,
    "EntityFormRow hands the status/origin color to RowShell",
  );
  assert.doesNotMatch(
    entityForms,
    /accents\.(gold|blue|teal)/,
    "EntityForms does not hard-pick a NavCard accent",
  );
  assert.match(
    listChrome,
    /"--card-accent": accent \?\? STRIP\[index % STRIP\.length\]\.color/,
    "RowShell lets the row override the position strip (and keeps it as fallback)",
  );
});
