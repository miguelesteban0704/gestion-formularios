import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato de la carga única del panel («Tus formularios»):
 * `Dashboard` posee la única lista (activos y archivados) y la comparte con
 * `FormsBrowser`, que filtra en cliente. Antes cada uno pedía su propia
 * lista (`formApi.list()` sin filtro para los conteos y otra filtrada en
 * `useForms`) y cada uno abría su suscripción SSE `general`, con lo que el
 * panel hacía dos cargas y dos refrescos por cada respuesta nueva.
 *   - Una sola petición inicial: `useForms({ includeArchived: true })`.
 *   - Conteos desde esa misma lista, sumando solo activos (como antes).
 *   - Una sola suscripción SSE en el padre, con recarga silenciosa.
 *   - `FormsBrowser` controlado no carga ni se suscribe; sin props sigue
 *     cargando con su propio `useForms` (Mis Formularios, escaparate).
 */

const read = (relative) => readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

const dashboard = read("src/pages/Dashboard.jsx");
const formsBrowser = read("src/components/forms/FormsBrowser.jsx");
const useForms = read("src/hooks/useForms.js");
const useRealtimeStats = read("src/hooks/useRealtimeStats.js");

test("dashboardCargaUnaSolaListaSinFiltro", () => {
  assert.match(dashboard, /useForms\(\{\s*includeArchived: true\s*\}\)/);
  assert.doesNotMatch(dashboard, /formApi\.list\(/, "sin segunda petición de lista");
  assert.doesNotMatch(dashboard, /loadAll|setAllForms/, "sin estado ni carga propios");
  assert.match(dashboard, /forms=\{allForms\}/);
  assert.match(dashboard, /remove=\{remove\}/);
  assert.match(dashboard, /duplicate=\{duplicate\}/);
  assert.match(dashboard, /patch=\{patch\}/);
  assert.doesNotMatch(dashboard, /onMutate=/, "mutar ya actualiza la lista compartida");
});

test("conteosYRefrescoVienenDeLaMismaLista", () => {
  assert.match(dashboard, /responses: active\.reduce\(/, "las respuestas suman solo activos");
  assert.match(dashboard, /views: active\.reduce\(/, "las vistas suman solo activos");
  assert.match(dashboard, /reload\(\{\s*silent: true\s*\}\)/, "el SSE recarga en silencio");
  assert.doesNotMatch(dashboard, /setAllForms\(\[\]\)/, "nada se vacía antes de recargar");
});

test("formsBrowserControladoFiltraEnClienteYNoCarga", () => {
  assert.match(formsBrowser, /const isControlled = formsProp !== undefined;/);
  assert.match(formsBrowser, /enabled: !isControlled/, "apaga su carga y su SSE si el padre posee la lista");
  assert.match(formsBrowser, /case "published":\s*\n\s*return !f\.isArchived && f\.status === "published";/);
  assert.match(formsBrowser, /case "draft":\s*\n\s*return !f\.isArchived && f\.status === "draft";/);
  assert.match(formsBrowser, /case "favorites":\s*\n\s*return !f\.isArchived && f\.isFavorite;/);
  assert.match(formsBrowser, /case "archived":\s*\n\s*return Boolean\(f\.isArchived\);/);
  assert.match(formsBrowser, /includes\(query\)/, "el buscador filtra por título en cliente");
});

test("useFormsDeduplicaYRespetaElModoControlado", () => {
  assert.match(useForms, /inflightRef/, "petición en curso deduplicada");
  assert.match(useForms, /includeArchived: "true"/, "la lista completa viaja con el flag");
  assert.match(useForms, /if \(!enabled\) \{\s*\n\s*updateIfCurrent\(\(\) => setLoading\(false\)\);/, "apagado no pide nada ni altera una carga posterior");
});

test("useRealtimeStatsPuedeApagarseSinConectar", () => {
  assert.match(useRealtimeStats, /enabled = true/);
  assert.match(useRealtimeStats, /if \(!enabled\) return;/, "sin conexión si el padre ya suscribe");
});
