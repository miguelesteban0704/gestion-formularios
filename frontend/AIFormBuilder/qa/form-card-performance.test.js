import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato de rendimiento: en el panel («Tus formularios») y en Mis
 * Formularios la rejilla puede pintar decenas de `FormCard`. El diseño
 * «Aperture» se mantiene, pero sin el coste continuo por tarjeta que
 * trababa la carga y el scroll:
 *   - Sin `backdrop-filter` en insignia/estrella (cada uno repintaba lo
 *     que hay detrás en cada frame de scroll) y sin `mix-blend-mode` en el
 *     grano de las tarjetas de la rejilla (`.form-card-lite`).
 *   - Sin filtro SVG (`feGaussianBlur`) ni `drop-shadow` en el abanico
 *     decorativo de la rejilla: el círculo ya es un degradado radial que
 *     se apaga solo, el blur no se nota.
 *   - El punto pulsante del badge de tiempo anima `transform`/`opacity`
 *     (compostable), no `box-shadow` (repintado por tarjeta y por frame).
 *   - `content-visibility: auto` en la raíz: lo que está fuera de la
 *     pantalla no se pinta ni se calcula hasta acercarse al viewport.
 *   - El seguimiento del puntero se limita a un rAF por frame (sin
 *     `getBoundingClientRect` por cada `pointermove`) y las variables
 *     `--nc-*` se escriben tal cual, sin estado de React.
 *   - `FormCard` es `memo` y `FormsBrowser` pasa callbacks estables:
 *     teclear en el buscador o cambiar un filtro heredado no re-renderiza
 *     la rejilla entera.
 * Alcance: solo la tarjeta de formulario en rejilla. Las cinco `NavCard`
 * del bento y las `StatCard` conservan el tratamiento completo (son diez,
 * no decenas, y su blur de fondo es el efecto buscado).
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const formCard = read("components/forms/FormCard.jsx");
const formsBrowser = read("components/forms/FormsBrowser.jsx");
const navCard = read("components/dashboard/NavCard.jsx");
const indexCss = read("index.css");
const formCardTimeCss = read("components/forms/form-card-time.css");

test("formCardRootCarriesTheLiteClass", () => {
  assert.match(
    formCard,
    /"dashboard-nav-card form-card-lite group relative flex flex-col overflow-visible"/,
    "la raíz de la tarjeta de rejilla lleva la clase ligera",
  );
  assert.doesNotMatch(navCard, /form-card-lite/, "el bento conserva el tratamiento completo, sin la clase ligera");
});

test("noBackdropBlurOrTransitionAllPerCard", () => {
  assert.doesNotMatch(formCard, /backdrop-blur/, "sin backdrop-filter por tarjeta: repinta el fondo en cada frame de scroll");
  assert.doesNotMatch(formCard, /transition-all/, "transiciones explícitas: `all` puede animar layout sin querer");
});

test("pointerTrackingIsRafThrottled", () => {
  assert.match(formCard, /requestAnimationFrame\(/, "el puntero se aplica como máximo una vez por frame");
  assert.match(formCard, /cancelAnimationFrame\(/, "al salir se cancela el frame pendiente");
  assert.match(formCard, /pointerFrameRef/, "el throttle vive en un ref, no en estado de React");
});

test("formCardIsMemoizedWithStableCallbacks", () => {
  assert.match(formCard, /export const FormCard = memo\(FormCardBase\);/, "FormCard no se re-renderiza si sus props no cambian");
  for (const handler of ["handleDuplicate", "handlePatch"]) {
    assert.match(
      formsBrowser,
      new RegExp(`const ${handler} = useCallback\\(`),
      `${handler} es estable para que el memo de la tarjeta muerda`,
    );
  }
});

test("liteCssKillsTheContinuousPaintCosts", () => {
  assert.match(
    indexCss,
    /\.form-card-lite \{\s*\n\s*content-visibility: auto;\s*\n\s*contain-intrinsic-size: auto 340px;/,
    "fuera de pantalla la tarjeta no se pinta ni se calcula",
  );
  assert.match(
    indexCss,
    /\.form-card-lite \.card-grain \{\s*\n\s*mix-blend-mode: normal;/,
    "el grano sin mezcla por tarjeta (el blend obliga a recomponer en cada scroll)",
  );
  assert.match(
    indexCss,
    /\.form-card-lite \.nc-layer-decor svg \{\s*\n\s*filter: none;/,
    "sin drop-shadow en el abanico de cada tarjeta",
  );
  assert.match(
    indexCss,
    /\.form-card-lite \.nc-layer-decor svg circle \{\s*\n\s*filter: none !important;/,
    "sin feGaussianBlur por tarjeta: el degradado radial ya se apaga solo",
  );
  assert.match(
    indexCss,
    /\.form-card-lite \{\s*\n\s*content-visibility: auto;\s*\n\s*contain-intrinsic-size: auto 340px;\s*\n\s*box-shadow:/,
    "la sombra de rejilla es corta (contacto + aura), sin la pila de difuminados grandes",
  );
  assert.match(
    indexCss,
    /\.form-card-lite \.form-card-header-tex \{\s*\n\s*display: none;/,
    "la cabecera no repite mesh/grano: ya se ve el de la tarjeta entera",
  );
  assert.match(
    formCard,
    /className="card-mesh form-card-header-tex pointer-events-none absolute inset-0"/,
    "la textura de cabecera lleva el gancho que la versión ligera apaga",
  );
});

test("timeBadgePulseRunsOnTheCompositor", () => {
  assert.match(
    formCardTimeCss,
    /\.form-card-time-dot::after \{[^}]*animation: form-card-time-pulse 2\.4s ease-out infinite;/,
    "el anillo del pulso vive en un pseudo-elemento animado",
  );
  assert.match(
    formCardTimeCss,
    /@keyframes form-card-time-pulse \{[\s\S]*?transform: scale\(1\.9\);[\s\S]*?opacity: 0;/,
    "el pulso anima transform/opacity (compostable), no box-shadow (repintado)",
  );
  assert.doesNotMatch(
    formCardTimeCss,
    /box-shadow: 0 0 0 0\.45rem/,
    "ya no hay un anillo de sombra que repintar en cada frame de cada tarjeta",
  );
});
