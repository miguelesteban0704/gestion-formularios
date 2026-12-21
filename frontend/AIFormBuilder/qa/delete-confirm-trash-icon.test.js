import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Todos los borrados del sitio (formulario, entidad, usuario, URL, respuesta,
 * cuenta nueva cancelada) pasan por `ConfirmModal danger`: unas páginas lo
 * montan directamente y el resto por `ConfirmProvider → DestructiveModal`.
 * El botón de eliminar llevaba un triángulo con «!» (AlertTriangle) mientras
 * el medallón ya mostraba la basura. Ahora ambos comparten el MISMO glifo:
 * Trash2 por omisión, o el icono propio de la acción (RefreshCw al regenerar).
 * El chip `md-btn-glyph` le da el acabado: pastilla teñida con el tono del
 * diálogo, filo en forced-colors, hover solo en punteros con hover y giro solo
 * sin prefers-reduced-motion.
 */

const read = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");
const modal = read("../src/components/ui/Modal.tsx");
const css = read("../src/index.css");
const provider = read("../src/feedback/ConfirmProvider.tsx");
const formsBrowser = read("../src/components/forms/FormsBrowser.jsx");
const builder = read("../src/pages/Builder.jsx");
const responses = read("../src/pages/Responses.jsx");

test("el botón de confirmación ya no importa ni pinta el triángulo de aviso", () => {
  assert.doesNotMatch(modal, /import\s*\{[^}]*AlertTriangle[^}]*\}/, "sin import de AlertTriangle");
  assert.doesNotMatch(modal, /<AlertTriangle\b/, "sin AlertTriangle en el JSX");
});

test("el botón destructivo usa el mismo glifo que el medallón", () => {
  assert.match(modal, /const Icon = CustomIcon \|\| \(danger \? Trash2 : Check\);/);
  assert.match(modal, /const ButtonIcon = danger \? Icon : null;/);
  const confirm = modal.slice(modal.indexOf("export function ConfirmModal"), modal.indexOf("export function DestructiveModal"));
  assert.match(confirm, /\{ButtonIcon && \([\s\S]*?className="md-btn-glyph"[\s\S]*?<ButtonIcon className="h-4 w-4" strokeWidth=\{2\} absoluteStrokeWidth \/>[\s\S]*?\)\}/);
});

test("el estado de carga sigue mostrando el spinner, no el glifo", () => {
  const confirm = modal.slice(modal.indexOf("export function ConfirmModal"), modal.indexOf("export function DestructiveModal"));
  const loading = confirm.slice(confirm.indexOf("{loading ? ("), confirm.indexOf(") : (", confirm.indexOf("{loading ? (")));
  assert.match(loading, /Loader2 className="h-4 w-4 animate-spin/);
  assert.doesNotMatch(loading, /ButtonIcon/);
});

test("los borrados de formulario, respuesta y borrador piden danger", () => {
  for (const [name, source] of [
    ["FormsBrowser", formsBrowser],
    ["Builder", builder],
    ["Responses", responses],
  ]) {
    const dialog = source.slice(source.indexOf("<ConfirmModal"));
    assert.match(dialog.slice(0, dialog.indexOf("/>")), /\bdanger\b/, `${name} pide el tono destructivo`);
  }
});

test("entidad, usuario y URL llegan al mismo DestructiveModal", () => {
  assert.match(provider, /<DestructiveModal\b/);
  assert.match(provider, /icon=\{request\?\.icon\}/, "el glifo propio de la acción llega al medallón y al botón");
});

test("el chip tiene pastilla teñida, filo transparente y transición acotada", () => {
  const chip = css.slice(css.indexOf(".md-btn-glyph {"), css.indexOf(".md-btn-glyph svg"));
  assert.match(chip, /border: 1px solid transparent/);
  assert.match(chip, /border-radius: 7px/);
  assert.match(chip, /background-color: color-mix\(in srgb, var\(--md-tone\) 18%, transparent\)/);
  assert.match(chip, /color: var\(--md-ink\)/);
  assert.match(chip, /transition-property: background-color, box-shadow;/);
  assert.doesNotMatch(chip, /transition:\s*all/);
});

test("el hover solo vive en punteros con hover y el giro tras prefers-reduced-motion", () => {
  const hover = css.slice(css.indexOf(".md-btn-glyph {"), css.indexOf("/* El giro es solo adorno"));
  assert.match(hover, /@media \(hover: hover\)/);
  assert.match(hover, /\.md-btn--tone:not\(:disabled\):hover \.md-btn-glyph/);
  assert.match(hover, /background-color: color-mix\(in srgb, var\(--md-tone\) 28%, transparent\)/);
  assert.doesNotMatch(hover, /transform:/);

  const motion = css.slice(css.indexOf("/* El giro es solo adorno"), css.lastIndexOf("/* ── Medallón: anillo"));
  assert.match(motion, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(motion, /transition-property: background-color, box-shadow, transform;/);
  assert.match(motion, /transform: translateY\(-1px\) rotate\(-8deg\)/);
  assert.match(motion, /@media \(hover: hover\)/);
});
