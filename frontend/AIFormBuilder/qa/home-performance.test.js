import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato de rendimiento: la portada pública (`/` → `PublishedForms` →
 * `HomeHeroSection` + rejilla de invitados) debe cargar sin delays y bajar
 * con el scroll fluido, con el mismo aspecto. Diagnóstico medido en Chrome
 * real (rueda real + PerformanceObserver): el ratón en el hero caía a ~30
 * FPS de mediana y el scroll tenía p90 de frame ≈67 ms. Causas:
 *   - `CyberGridCanvas` redibujaba cada frame SIN PAUSA aunque el hero
 *     quedara fuera de pantalla: rejilla completa + un degradado radial
 *     nuevo por partícula y por frame, para siempre.
 *   - Tres auroras `blur-[100–120px]` animadas con framer-motion (JS en
 *     cada frame) y dos capas `mix-blend-*` a pantalla completa, más
 *     `backdrop-blur` en badge, CTAs, consola, tarjetas del bento y chips.
 *   - El spotlight seguía al puntero repintando un degradado por cada
 *     `pointermove` (sin throttle) y `CountUp` re-renderizaba React en
 *     cada frame de su tween.
 *   - El header fijo `.glass` (blur 14px) re-desenfocaba el fondo en cada
 *     frame de scroll, la paleta de comandos se parseaba siempre aunque
 *     esté cerrada, y la página sumaba TRES entradas a la vez (transición
 *     del layout + `animate-page-enter` + entradas del hero).
 * Correcciones fijadas aquí:
 *   - Sin framer-motion en el hero: entradas y bucles decorativos en CSS
 *     (`transform`/`opacity`, corren en el compositor) y el tilt/spotlight
 *     con rAF como en `FormCard` (variables/transform directo, sin estado).
 *   - Canvas en dos capas: rejilla ESTÁTICA prerenderizada (solo se
 *     repinta al redimensionar o cambiar de tema) + partículas con sprites
 *     de resplandor pre-renderizados; el bucle se pausa fuera de pantalla
 *     (IntersectionObserver) y con `prefers-reduced-motion` se dibuja un
 *     solo frame. La sección lleva `home-hero--idle` fuera de pantalla y
 *     el CSS pone en pausa todos sus bucles decorativos.
 *   - Sin `backdrop-blur` ni `mix-blend-mode` en el hero (los fondos ya
 *     eran translúcidos; se sube un punto la opacidad) y sin blur[A]
 *     gigantes en las auroras (degradado radial suave en su lugar).
 *   - En la home el header va SIN blur (`.home-shell .glass`, fondo sólido
 *     equivalente): el blur del header se paga en cada frame de scroll.
 *   - `CommandPalette` con React.lazy (solo se carga al abrir con ⌘K) y
 *     fuera el `animate-page-enter` duplicado de `PublishedForms`.
 *   - `will-change` permanente fuera de `.filter-item`: retenía una capa
 *     por tarjeta de la rejilla de invitados para siempre.
 * Alcance: solo la portada pública. El resto de páginas conserva su
 * .glass, su framer-motion y su paleta tal cual.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const hero = read("components/public/HomeHeroSection.jsx");
const indexCss = read("index.css");
const layout = read("layouts/DashboardLayout.jsx");
const published = read("pages/PublishedForms.jsx");
const filteredCss = read("components/forms/FilteredFormsList.css");

test("heroRunsWithoutFramerMotion", () => {
  assert.doesNotMatch(hero, /from "framer-motion"/, "sin framer-motion: sus bucles infinitos ocupan el hilo principal en cada frame");
  assert.doesNotMatch(hero, /useMotionTemplate/, "el degradado del spotlight ya no se repinta por pointermove: sigue al cursor con transform");
  assert.doesNotMatch(hero, /backdrop-blur/, "sin backdrop-filter en el hero: se paga en cada frame de scroll y de ratón");
  assert.doesNotMatch(hero, /mix-blend-/, "sin mix-blend-mode a pantalla completa en el hero");
  assert.doesNotMatch(hero, /blur-\[(100|110|120)px\]/, "las auroras ya no son círculos con blur gigante animado");
});

test("heroPausesEverythingOffscreen", () => {
  assert.match(hero, /IntersectionObserver/, "el canvas y los bucles se pausan cuando el hero sale de pantalla");
  assert.match(hero, /home-hero--idle/, "la sección marca su estado en reposo para que el CSS pause los bucles decorativos");
  assert.match(indexCss, /\.home-hero--idle[^{]*\{[^}]*animation-play-state: paused/, "CSS: fuera de pantalla no corre ninguna animación decorativa del hero");
});

test("canvasRunsOnPrerenderedLayersAndSprites", () => {
  assert.match(hero, /document\.createElement\("canvas"\)/, "la rejilla estática se prerenderiza en un canvas oculto");
  assert.match(hero, /createRadialGradient/, "el resplandor de partícula se prerenderiza como sprite una sola vez");
  assert.doesNotMatch(hero, /glow\.addColorStop/g, "nada de crear un degradado radial por partícula y por frame");
});

test("pointerAndCountersAvoidReactRenders", () => {
  assert.match(hero, /pointerFrameRef/, "el puntero se aplica como máximo una vez por frame (rAF), igual que en FormCard");
  assert.match(hero, /textContent/, "CountUp escribe el número en el nodo, sin re-renderizar React por frame");
  assert.doesNotMatch(hero, /const \[count, setCount\] = useState/, "CountUp ya no vive en estado de React");
});

test("homeShellDropsHeaderBlurAndDefersPalette", () => {
  assert.match(
    indexCss,
    /\.home-shell \.glass \{[^}]*backdrop-filter: none;/,
    "en la home el header/aside van con fondo sólido, sin re-desenfocar el fondo en cada frame de scroll",
  );
  assert.match(layout, /home-shell/, "el layout marca la ruta raíz para apagar el blur del header solo en la portada");
  assert.match(
    layout,
    /lazy\(\(\) => import\("\.\.\/components\/CommandPalette\.jsx"\)/,
    "la paleta de comandos se carga solo al abrirla (⌘K), no en el JS inicial de cada página",
  );
  assert.doesNotMatch(published, /animate-page-enter/, "sin doble animación de entrada: la transición del layout ya anima la página");
});

test("noPermanentWillChangeOnGridItems", () => {
  assert.doesNotMatch(filteredCss, /will-change/, "will-change permanente retenía una capa por tarjeta de la rejilla pública");
});
