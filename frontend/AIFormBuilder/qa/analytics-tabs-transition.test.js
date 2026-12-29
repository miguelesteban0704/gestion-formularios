import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { MemoryRouter } from "react-router-dom";

/**
 * Pestañas «Estadísticas ⇄ Respuestas» de la página de estadísticas de un
 * formulario:
 *
 * 1. El fondo (píldora) y el color del texto activo responden al instante:
 *    sin View Transitions (captura raíz + `flushSync` que retrasaban el primer
 *    pintado ~350 ms), sin montar/desmontar `.fh-pill` ni animarla desde
 *    `opacity: 0`, y sin transición lenta de `color`.
 * 2. El relevo de contenido es suave y barato: las dos vistas permanecen
 *    montadas (Inbox se monta perezosamente la primera vez), `ExportMenu` no
 *    entra/sale moviendo la cabecera y la entrada del panel usa solo
 *    `opacity`/`transform` con guardia de movimiento reducido.
 */

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

const headerJsxRaw = read("src/components/forms/FormPageHeader.jsx");
const headerJsx = stripComments(headerJsxRaw);
const headerCss = stripComments(read("src/components/forms/formpageheader.css"));
const analyticsJsxRaw = read("src/pages/Analytics.jsx");
const analyticsJsx = stripComments(analyticsJsxRaw);

function blockOf(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = css.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `falta la regla ${selector}`);
  return m[1];
}

test("la cabecera no usa View Transitions ni animaciones de nacimiento de la píldora", () => {
  assert.doesNotMatch(headerJsx, /startViewTransition/, "sin startViewTransition en switchView");
  assert.doesNotMatch(headerJsx, /flushSync/, "sin flushSync bloqueando el hilo principal");
  assert.doesNotMatch(headerCss, /view-transition/i, "sin view-transition-name ni pseudo-elementos VT");
  assert.doesNotMatch(headerCss, /fh-pill-in/, "la píldora no nace con opacity 0 / scale(.85)");
  assert.doesNotMatch(headerCss, /fh-pop/, "el icono de la pestaña activa no remonta con fh-pop");
});

test("la píldora es única y persistente a nivel de nav; color activo sin retardo", () => {
  assert.equal(
    (headerJsx.match(/className="fh-pill"/g) || []).length,
    1,
    "un solo elemento .fh-pill persistente, no uno por pestaña",
  );
  const componentBody = headerJsx.slice(headerJsx.indexOf("export function FormPageHeader"));
  assert.doesNotMatch(componentBody, /const Label\s*=/, "Label fuera del render para no remontar el contenido");

  const tabRule = blockOf(headerCss, ".fh-tab");
  assert.doesNotMatch(tabRule, /transition:\s*all/, "sin transition: all en .fh-tab");
  assert.match(
    tabRule,
    /transition:\s*none/,
    "transition: none explícito en .fh-tab para ganar a la regla global `button { transition: ... color 200ms }` de index.css",
  );

  const countRule = blockOf(headerCss, ".fh-count");
  assert.match(countRule, /transition:\s*none/, "la pastilla del contador también cambia de color sin retardo");

  const pillRule = blockOf(headerCss, ".fh-pill");
  assert.match(pillRule, /position:\s*absolute/);
  assert.match(pillRule, /pointer-events:\s*none/);
  assert.doesNotMatch(pillRule, /animation:/, "la píldora persistente no usa animation de entrada");
  assert.match(pillRule, /transition:[^;]*transform/, "el deslizamiento usa transform");
});

test("SSR: exactamente una .fh-pill hija de nav y una sola pestaña activa en cada vista", async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "fh-tabs-qa-"));
  const vite = await createServer({
    root,
    configFile: false,
    cacheDir,
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.join(root, "src"),
        sonner: path.join(root, "src/components/ui/Toast.tsx"),
      },
    },
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    logLevel: "silent",
  });

  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "formly_language" ? "es" : null), setItem: () => {} },
  });

  try {
    const [{ FormPageHeader }, { LanguageProvider }, { AuthContext }] = await Promise.all([
      vite.ssrLoadModule("/src/components/forms/FormPageHeader.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
      vite.ssrLoadModule("/src/contexts/AuthContext.jsx"),
    ]);

    const render = (activeView) =>
      renderToStaticMarkup(
        React.createElement(
          AuthContext.Provider,
          {
            value: {
              user: { _id: "u1", role: "entity_admin", entity: { code: "minjus" } },
              isAuthenticated: true,
              authLoading: false,
            },
          },
          React.createElement(
            LanguageProvider,
            null,
            React.createElement(
              MemoryRouter,
              { initialEntries: ["/panel-gestion/minjus/formularios/f1/estadisticas"] },
              React.createElement(FormPageHeader, {
                form: { _id: "f1", title: "Encuesta", status: "published", responseCount: 17, views: 30 },
                activeView,
                onViewChange: () => {},
              }),
            ),
          ),
        ),
      );

    for (const activeView of ["stats", "responses"]) {
      const html = render(activeView);
      assert.equal((html.match(/class="fh-pill"/g) || []).length, 1, `una sola píldora con activeView=${activeView}`);
      assert.match(html, /<nav class="fh-tabs"[^>]*><span class="fh-pill"/, "la píldora es hija directa de .fh-tabs");

      const buttons = html.match(/<button[^>]*class="[^"]*fh-tab[^"]*"[^>]*>[\s\S]*?<\/button>/g) || [];
      assert.equal(buttons.length, 2, "entity_admin ve exactamente Respuestas y Estadísticas");
      const activeButtons = buttons.filter((b) => /is-active/.test(b));
      assert.equal(activeButtons.length, 1, "solo una pestaña activa");
      if (activeView === "stats") {
        assert.match(activeButtons[0], /Estadísticas/);
        assert.match(activeButtons[0], /aria-current="true"/);
      } else {
        assert.match(activeButtons[0], /Respuestas/);
      }
      // Ninguna píldora queda dentro de una pestaña.
      for (const b of buttons) assert.doesNotMatch(b, /fh-pill/);
    }
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete globalThis.localStorage;
    await vite.close();
    try { fs.rmSync(cacheDir, { recursive: true, force: true }); } catch {}
  }
});

test("Analytics mantiene montados los paneles con crossfade compositor y content-visibility (sin inert)", () => {
  const analyticsRender = analyticsJsx.slice(analyticsJsx.lastIndexOf("return ("));
  assert.doesNotMatch(analyticsRender, /view\s*===\s*"responses"\s*\?/, "no desmonta el árbol de stats con un ternario en el JSX");
  assert.doesNotMatch(analyticsRender, /view\s*===\s*"stats"\s*\?\s*<ExportMenu/, "ExportMenu no se desmonta al cambiar de pestaña");

  // Panel de estadísticas siempre en el JSX, oculto (no desmontado) cuando toca Respuestas.
  assert.match(analyticsJsx, /statsPanelRef/, "ref al panel de estadísticas");
  assert.match(analyticsJsx, /responsesPanelRef/, "ref al panel de respuestas");
  assert.match(analyticsJsx, /stageRef/, "ref al escenario que conserva la altura animada");

  // Nunca display:none (desmonta SVG de Recharts y reanima `.ix-row`) ni
  // visibility/inert en paneles (invalidan estilo de miles de descendientes:
  // inert por sí solo cuesta ~100 ms de UpdateLayoutTree al alternar).
  assert.doesNotMatch(analyticsJsx, /&&\s*"hidden"/, "los paneles no usan `hidden` (display:none)");
  assert.doesNotMatch(analyticsJsx, /\binert\s*=/, "sin inert en los paneles (dispara UpdateLayoutTree masivo)");
  assert.doesNotMatch(analyticsJsx, /invisible[^\n]*max-w-7xl|max-w-7xl[^\n]*invisible/, "paneles no alternan `invisible` (visibility heredada)");

  // Los dos paneles tienen SIEMPRE la misma caja absoluta (no saltan entre flujo y absolute)
  // y transition:none en línea para que ninguna regla global de CSS (transition: all/opacity)
  // retrase el opacity animado por WAAPI ni deje 1 frame en 0 en reduced-motion.
  const fixedBoxes = analyticsJsx.match(/className="[^"]*absolute inset-x-0 top-0[^"]*"/g) || [];
  assert.ok(fixedBoxes.length >= 2, `ambos paneles son absolute fijos (encontrados ${fixedBoxes.length})`);
  assert.match(analyticsJsx, /transition:\s*"none"/, "los paneles desactivan transiciones CSS propias (solo WAAPI)");

  // content-visibility:hidden oculta los DESCENDIENTES, pero la caja del propio
  // panel (absolute, con contain-intrinsic-size) sigue recibiendo clics si queda
  // encima en el orden de pintado. Sin pointer-events:none en el inactivo, la caja
  // invisible de Estadísticas tapaba las filas y el buscador de Bandeja.
  assert.match(analyticsJsx, /RESPONSES_PANEL_INITIAL_STYLE\s*=\s*\{[^}]*pointerEvents:\s*"none"/s, "el estilo inicial del panel de Respuestas desactiva pointer-events");
  assert.match(analyticsJsx, /STATS_PANEL_INITIAL_STYLE\s*=\s*\{[^}]*pointerEvents:\s*"auto"/s, "el estilo inicial del panel de Estadísticas activa pointer-events");

  // El inactivo se retira con content-visibility: hidden AL TERMINAR el fundido
  // de salida (sus descendientes salen de tab-order/lectores/pintado) y con
  // pointer-events: none desde el instante 0 del cambio (su caja propia nunca
  // intercepta clics), conservando el DOM y el layout de Recharts/Inbox.
  assert.match(analyticsJsx, /\.style\.contentVisibility\s*=\s*"hidden"/, "el panel saliente queda en content-visibility: hidden tras salir");
  assert.match(analyticsJsx, /\.style\.contentVisibility\s*=\s*"visible"/, "el panel entrante recupera content-visibility: visible");
  assert.match(analyticsJsx, /prefers-reduced-motion:\s*reduce/);
  assert.match(analyticsJsx, /cur\.style\.contentVisibility\s*=\s*"hidden"[\s\S]*prev\.style\.contentVisibility|contentVisibility[\s\S]{0,1200}reducedMotion|reducedMotion[\s\S]{0,1200}contentVisibility/, "con movimiento reducido se oculta al instante");

  // Crossfade WAAPI solo con opacity/transform (sin fill:forwards que deje capas retenidas),
  // interrumpible: arranca desde la opacidad/transform visuales en curso.
  assert.match(analyticsJsx, /fadeIn\s*=\s*active\.animate\(\s*\[\s*\{\s*opacity:\s*startOpacity,\s*transform:\s*startTransform\s*\},\s*\{\s*opacity:\s*1,\s*transform:\s*"translate3d\(/, "entrada WAAPI con opacity + translate3d desde el valor en curso");
  assert.match(analyticsJsx, /fadeOut\s*=\s*inactive\.animate\(\s*\[\s*\{\s*opacity:\s*prevOpacity\s*\},\s*\{\s*opacity:\s*0\s*\}\s*\]/, "salida WAAPI con fundido opacity -> 0 desde el valor en curso");
  const readComputedIdx = analyticsJsx.indexOf("getComputedStyle(active)");
  const cancelIdx = analyticsJsx.indexOf("animsRef.current) a.cancel()");
  assert.ok(readComputedIdx !== -1 && cancelIdx !== -1 && readComputedIdx < cancelIdx, "se lee el estilo visual en curso antes de cancelar animaciones previas");
  assert.doesNotMatch(analyticsJsx, /fill:\s*"forwards"/, "sin fill:forwards permanente en la animación de pestañas");

  // La entrada del cuerpo no re-renderiza los charts ni Inbox al cambiar `view`.
  assert.match(analyticsJsx, /memo\(/, "el cuerpo de estadísticas está memoizado para no reconciliar Recharts al alternar pestañas");
  assert.match(analyticsJsx, /useMemo\(\(\)\s*=>\s*\(?<Inbox formId=\{id\} embedded \/>\)?,\s*\[id\]\)/, "el elemento <Inbox> se memoiza por id");

  // Inbox se monta UNA vez (precargado en reposo tras cargar stats o al primer clic) y no se vuelve a montar.
  assert.match(analyticsJsx, /mountResponses/, "estado que monta Respuestas una sola vez");
  assert.match(analyticsJsx, /requestIdleCallback/, "precarga de Inbox en tiempo ocioso para que el 1er clic tampoco monte 1800 nodos");
  assert.match(analyticsJsx, /<Inbox formId=\{id\} embedded \/>/);

  // Altura del escenario sincronizada con el panel activo (sin márgenes colapsados)
  // desde que desaparece el skeleton (no esperar al idle de precarga: los hijos
  // son absolute y sin altura explícita el escenario mediría 0 px con overflow clip).
  assert.match(analyticsJsx, /ResizeObserver/, "ResizeObserver mantiene la altura del escenario al cambiar contenido/ancho");
  assert.match(analyticsJsx, /\}, \[view, mountResponses, loading\]\);/, "el layout effect de paneles también corre al terminar loading");

  assert.doesNotMatch(analyticsJsx, /from "framer-motion"/, "sin framer-motion en esta página");
});

/* Ejecuta el `syncTabPanels` REAL sobre paneles simulados para comprobar el
   contrato de hit-testing en cada instante (reposo, fundido en curso, reduced
   motion y relevos interrumpidos). */
function loadSyncTabPanels({ reducedMotion = false } = {}) {
  const start = analyticsJsx.indexOf("function syncTabPanels(");
  assert.ok(start !== -1, "syncTabPanels definida en Analytics.jsx");
  const paramsEnd = analyticsJsx.indexOf(")", start);
  const braceStart = analyticsJsx.indexOf("{", paramsEnd);
  let depth = 0;
  let end = -1;
  for (let i = braceStart; i < analyticsJsx.length; i += 1) {
    if (analyticsJsx[i] === "{") depth += 1;
    else if (analyticsJsx[i] === "}") {
      depth -= 1;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  assert.ok(end !== -1, "llaves balanceadas en syncTabPanels");
  const code = analyticsJsx.slice(start, end);
  const win = {
    matchMedia: () => ({ matches: reducedMotion }),
    getComputedStyle: (el) => ({ opacity: el.style.opacity ?? "1", transform: el.style.transform || "none" }),
  };
  return new Function("window", `${code}\nreturn syncTabPanels;`)(win);
}

function makeFakePanel(initialStyle, height = 1200) {
  const anims = [];
  return {
    el: {
      style: { ...initialStyle },
      offsetHeight: height,
      animate() {
        let resolve;
        const finished = new Promise((r) => { resolve = r; });
        const anim = { cancelled: false, finished, cancel() { this.cancelled = true; } };
        anims.push({ anim, resolve });
        return anim;
      },
    },
    anims,
    settleAll() { for (const a of anims) a.resolve(); },
  };
}

test("hit-testing: el panel inactivo nunca intercepta clics en Bandeja ni en Stats (pointer-events)", async () => {
  const sync = loadSyncTabPanels();
  const flush = () => new Promise((r) => setTimeout(r, 0));

  const statsInit = { contentVisibility: "visible", opacity: "1", pointerEvents: "auto" };
  const respInit = { contentVisibility: "hidden", opacity: "0", pointerEvents: "none" };
  let stats = makeFakePanel(statsInit, 1264);
  let resp = makeFakePanel(respInit, 4834);
  const stage = { style: {} };
  const switchTokenRef = { current: 0 };
  const animsRef = { current: [] };

  const run = (view, previousView) => sync({
    stage,
    statsPanel: stats.el,
    responsesPanel: resp.el,
    view,
    previousView,
    switchTokenRef,
    animsRef,
  });

  // 1. Montaje inicial en Stats
  run("stats", "stats");
  assert.equal(stats.el.style.pointerEvents, "auto");
  assert.equal(resp.el.style.pointerEvents, "none");

  // 2. Cambio a Respuestas: desde el primer instante (antes de acabar el
  //    fundido de salida de 150 ms) la Bandeja recibe clics y Stats NO.
  run("responses", "stats");
  assert.equal(resp.el.style.contentVisibility, "visible");
  assert.equal(resp.el.style.pointerEvents, "auto", "Bandeja clicable durante su entrada");
  assert.equal(stats.el.style.pointerEvents, "none", "Stats no intercepta clics durante su salida");
  stats.settleAll();
  await flush();
  assert.equal(stats.el.style.contentVisibility, "hidden");
  assert.equal(stats.el.style.pointerEvents, "none");

  // 3. Relevo rápido interrumpido R -> E -> R: la promesa antigua no pisa nada.
  run("stats", "responses");
  assert.equal(stats.el.style.pointerEvents, "auto");
  assert.equal(resp.el.style.pointerEvents, "none");
  run("responses", "stats");
  assert.equal(resp.el.style.pointerEvents, "auto");
  assert.equal(stats.el.style.pointerEvents, "none");
  stats.settleAll();
  resp.settleAll();
  await flush();
  assert.equal(resp.el.style.contentVisibility, "visible");
  assert.equal(resp.el.style.pointerEvents, "auto");
  assert.equal(stats.el.style.contentVisibility, "hidden");
  assert.equal(stats.el.style.pointerEvents, "none");

  // 4. Vuelta a Stats: el panel de Bandeja deja de capturar cualquier clic.
  run("stats", "responses");
  assert.equal(stats.el.style.pointerEvents, "auto");
  assert.equal(resp.el.style.pointerEvents, "none");
  resp.settleAll();
  await flush();
  assert.equal(resp.el.style.contentVisibility, "hidden");
  assert.equal(resp.el.style.pointerEvents, "none");

  // 5. Precarga en reposo (`previousView === view`) cuando Inbox termina de montar.
  resp = makeFakePanel({ ...respInit, pointerEvents: "auto" }, 4834);
  run("stats", "stats");
  assert.equal(resp.el.style.pointerEvents, "none", "precarga de Inbox en segundo plano no lo deja clicable bajo Stats");

  // 5b. Justo tras quitar el skeleton (`loading` -> false), Inbox aún NO está
  //     montado (`responsesPanel` null): no revienta y el escenario ya toma la
  //     altura real del panel de Estadísticas.
  const stageEarly = { style: {} };
  assert.doesNotThrow(() => sync({
    stage: stageEarly,
    statsPanel: stats.el,
    responsesPanel: null,
    view: "stats",
    previousView: "stats",
    switchTokenRef,
    animsRef,
  }), "syncTabPanels tolera responsesPanel null antes de la precarga");
  assert.equal(stageEarly.style.height, `${stats.el.offsetHeight}px`, "el escenario recibe altura desde el primer pintado de Stats");

  // 6. Movimiento reducido: estado final y pointer-events inmediatos.
  const syncRm = loadSyncTabPanels({ reducedMotion: true });
  syncRm({
    stage,
    statsPanel: stats.el,
    responsesPanel: resp.el,
    view: "responses",
    previousView: "stats",
    switchTokenRef,
    animsRef,
  });
  assert.equal(resp.el.style.pointerEvents, "auto");
  assert.equal(stats.el.style.pointerEvents, "none");
  assert.equal(stats.el.style.contentVisibility, "hidden");
});
