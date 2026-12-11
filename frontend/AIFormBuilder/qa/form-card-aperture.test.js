import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: las tarjetas de formularios (`FormCard`) llevan el diseño
 * «Aperture» de las cinco `NavCard` del bento, sin cambiar la filosofía de
 * color vigente (`formCardAccent` por estado y origen) ni su contenido.
 * `FormCard` es la tarjeta que pinta «Tus formularios» en el panel
 * (`Dashboard`) y la página de Mis Formularios, ambas vía `FormsBrowser`.
 * Quedan fuera, intactas: las tarjetas de estadísticas (`StatCard`), los
 * conteos de respuestas y las filas de administración (`PublicFormCard`).
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const formCard = read("components/forms/FormCard.jsx");
const formsBrowser = read("components/forms/FormsBrowser.jsx");
const dashboard = read("pages/Dashboard.jsx");
const myForms = read("pages/MyForms.jsx");
const navCard = read("components/dashboard/NavCard.jsx");
const publicFormCard = read("components/admin/PublicFormCard.jsx");
const cardJsx = read("components/ui/Card.jsx");
const indexCss = read("index.css");

test("formCardRootCarriesTheApertureSystem", () => {
  assert.match(
    formCard,
    /"dashboard-nav-card form-card-lite group relative flex flex-col overflow-visible"/,
    "la raíz de la tarjeta lleva dashboard-nav-card (y la clase ligera de rejilla, ver form-card-performance)",
  );
  assert.match(formCard, /data-variant="tile"/, "sin variante insignia, como las NavCard de contenido");
  assert.doesNotMatch(formCard, /<Card\s*\n\s*hover/, "sin el `hover` de Card: la elevación la pone Aperture");

  for (const layer of ["nc-dots", "nc-foil", "nc-ticks", "nc-edge"]) {
    assert.match(
      formCard,
      new RegExp(`<span aria-hidden="true" className="${layer}" />`),
      `la tarjeta pinta la capa ${layer} como las NavCard`,
    );
  }
  assert.match(formCard, /className="nc-layer-decor pointer-events-none/, "el abanico gana el parallax contra el cursor");

  // Mismo seguimiento del cursor que NavCard, sin estado ni renders.
  assert.match(formCard, /onPointerMove=\{handlePointerMove\}/, "la raíz sigue al puntero");
  assert.match(formCard, /onPointerLeave=\{handlePointerLeave\}/, "al salir se restaura el reposo");
  assert.match(formCard, /event\.pointerType !== "mouse"/, "solo con ratón: en táctil no hay salto");
  for (const prop of ["--nc-mx", "--nc-my", "--nc-px", "--nc-py", "--nc-rx", "--nc-ry", "--nc-fx"]) {
    assert.ok(formCard.includes(`"${prop}"`), `el puntero escribe ${prop}`);
  }
  assert.match(formCard, /removeProperty\(name\)/, "al salir se borran las variables");
});

test("formCardKeepsItsColorPhilosophyAndContent", () => {
  assert.match(
    formCard,
    /const accent = formCardAccent\(form, strip\.color\);/,
    "el color sigue saliendo de estado + origen",
  );
  assert.match(formCard, /"--card-accent": accent/, "la superficie se tiñe con ese acento");
  assert.match(formCard, /hexToRgba\(accent, 0\.17\)/, "la cabecera se tiñe con ese acento");
  assert.match(formCard, /<CardDecor variant=\{strip\.decor\} color=\{accent\}/, "el abanico se tiñe con ese acento");
  assert.doesNotMatch(
    formCard,
    /--color-(public|unlisted|private)/,
    "el acento no pasa a depender de la visibilidad",
  );

  // El título lee la línea del ::after de Aperture sin perder su botón.
  assert.match(
    formCard,
    /<h3 className="[^"]*relative min-w-0 flex-1">\s*<button/,
    "el título va en h3 (lo lee la línea de Aperture)",
  );
  assert.match(
    formCard,
    /onClick=\{\(\) => navigate\(ro \? publicFormPath\(form\.slug\) : builderPath\(language, form\._id, \{\}, entityCode\)\)\}/,
    "el botón del título conserva su destino",
  );
  assert.match(formCard, /data-testid="form-card"/, "la tarjeta conserva su identidad para pruebas");
});

test("theSameCardPaintsYourFormsAndMyForms", () => {
  assert.match(formsBrowser, /import \{ FormCard \} from "\.\/FormCard\.jsx";/, "FormsBrowser usa FormCard");
  assert.match(formsBrowser, /<FormCard\s/, "FormsBrowser pinta FormCard en la rejilla");
  assert.match(dashboard, /<FormsBrowser\s/, "«Tus formularios» del panel pinta FormsBrowser");
  assert.match(myForms, /<FormsBrowser\s/, "Mis Formularios pinta FormsBrowser");
});

test("scopeStopsAtTheFormCards", () => {
  assert.doesNotMatch(dashboard, /FormVisibilityCard/, "las tarjetas de visibilidad del panel no cambian");
  assert.match(
    dashboard,
    /icon=\{DoorOpenIcon\}\s+label=\{rt\("visibilityPublic"\)\}\s+value=\{counts\.visibility\.public\}/,
    "Públicos sigue siendo StatCard con su conteo",
  );
  assert.doesNotMatch(
    cardJsx.match(/export function StatCard[\s\S]*?\n\}/)?.[0] ?? "",
    /dashboard-nav-card/,
    "StatCard (estadísticas) no recibe Aperture",
  );
  assert.doesNotMatch(publicFormCard, /dashboard-nav-card/, "las filas de administración no reciben Aperture");
  assert.match(navCard, /dashboard-nav-card/, "las NavCard conservan su clase raíz");
});

test("keyboardFocusInsideTheCardLightsTheSameState", () => {
  assert.match(indexCss, /\.dashboard-nav-card:focus-within \{/, "el foco interior enciende el haz");
  assert.match(indexCss, /\.dashboard-nav-card:focus-within h3::after \{/, "el foco interior alarga la línea del título");
  assert.match(indexCss, /\.dashboard-nav-card:focus-within \.nc-ticks \{/, "el foco interior muestra las marcas de esquina");
});
