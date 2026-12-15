import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: TODA la estructura de la Bandeja de entrada vive en
 * `src/pages/Inbox.jsx`, excepto `RespondentCard` (a petición expresa del
 * usuario, sigue importado). Los estilos de página viven en
 * `src/pages/inbox.css` (clases `ix-*`), importado por el propio Inbox.
 *
 * Color primordial de la página: #001eff (`--ix-primary` en inbox.css).
 * Las tarjetas tienen cuerpo en reposo (superficie, borde, sombra suave,
 * riel del formulario visible) y la «X» del buscador no se desplaza al
 * pasar el cursor (la regla global de escala de botones de index.css
 * pisaba su translateY(-50%); inbox.css la contrarresta con una regla
 * más específica).
 *
 * Los archivos originales NO se borran: son primitivas compartidas con
 * el resto del sitio y siguen en su sitio.
 */

const src = readFileSync(
  new URL("../src/pages/Inbox.jsx", import.meta.url),
  "utf8",
);
const css = readFileSync(
  new URL("../src/pages/inbox.css", import.meta.url),
  "utf8",
);

test("inboxDefinesItsComponentsLocallyAndImportsNoPagePieces", () => {
  assert.doesNotMatch(
    src,
    /from "\.\.\/components\/ui\/(Input|Avatar|Feedback|TimeBadge|TimeAgo|Drawer|Button)\.jsx"/,
    "Inbox no importa ya esas piezas de components/ui",
  );
  assert.doesNotMatch(
    src,
    /from "\.\.\/components\/responses\/AnswerItem\.jsx"/,
    "Inbox no importa AnswerItem de components/responses",
  );
  assert.doesNotMatch(
    src,
    /from "\.\/Insights\.jsx"/,
    "Inbox no importa PageHeader de Insights.jsx",
  );
  assert.doesNotMatch(
    src,
    /from "\.\.\/(lib\/(responseDisplay|clipboard)|hooks\/useOverlay)/,
    "Inbox no importa los ayudantes de AnswerItem/Drawer de lib ni de hooks",
  );
  assert.match(src, /import "\.\/inbox\.css";/, "Inbox importa su CSS de página");
  for (const def of [
    /const Input = forwardRef\(function Input\(/,
    /function Avatar\(\{/,
    /function Skeleton\(\{/,
    /function EmptyState\(\{/,
    /function TimeAgo\(\{/,
    /function TimeBadge\(\{/,
    /function PageHeader\(\{/,
    /function useFocusTrap\(/,
    /function useBodyScrollLock\(/,
    /function useEscapeKey\(/,
    /function Drawer\(\{/,
    /const Button = forwardRef\(function Button\(/,
    /function answerDisplay\(/,
    /async function copyText\(/,
    /function AnswerItem\(\{/,
  ]) {
    assert.match(src, def, `Inbox define localmente: ${def}`);
  }
});

test("inboxStillUsesThoseComponentsWithTheSameMarkup", () => {
  for (const use of [
    /<PageHeader/,
    /<Input/,
    /<Avatar name=\{name\} color=\{r\.formColor\} \/>/,
    /<Skeleton className="h-9 w-9 shrink-0 rounded-full" \/>/,
    /<EmptyState/,
    /<TimeBadge date=\{r\.submittedAt\} \/>/,
    /<Drawer/,
    /<Button variant="secondary" size="sm"/,
    /<AnswerItem key=\{a\.questionId \?\? i\}/,
  ]) {
    assert.match(src, use, `la sección sigue usando: ${use}`);
  }
  assert.match(
    src,
    /skeleton-shimmer animate-shimmer rounded-lg/,
    "el Skeleton conserva sus clases de estilo originales",
  );
  assert.match(
    src,
    /drawer-shell absolute right-0 top-0/,
    "el Drawer conserva su clase de cristal y posición originales",
  );
  assert.match(
    src,
    /import "\.\.\/components\/ui\/crystal\.css";/,
    "la página importa crystal.css para el fondo del drawer, como hacía Drawer.jsx",
  );
});

test("pagePrimaryColorIs001effAndCardChromeUsesIt", () => {
  assert.match(css, /:root \{ --ix-primary: #001eff; \}/, "token del color primordial de la página");
  assert.doesNotMatch(css, /--color-brand-/, "inbox.css ya no depende de la paleta brand para sus acentos");
  assert.match(
    css,
    /\.ix-chip\[data-active\] \{[^}]*background: var\(--ix-primary\)/,
    "el chip activo se tiñe del color primordial",
  );
  assert.match(
    css,
    /\.ix-search input:focus \{[^}]*border-color: var\(--ix-primary\)/,
    "el buscador enfoca en el color primordial",
  );
  assert.match(src, /r\.formColor \|\| "var\(--ix-primary\)"/, "el tono por defecto de la tarjeta es el color primordial");
  assert.match(src, /"--rail": tone/, "la tarjeta recibe el color de su formulario para fondo y riel");
  assert.match(css, /\.ix-time \{[^}]*color: var\(--ix-primary\);/, "el badge de tiempo se tiñe del color primordial");
  assert.match(css, /\.ix-time \{[^}]*border-radius: 999px;/, "el tiempo relativo es una píldora badge");
  assert.match(css, /@keyframes ix-time-pulse/, "el punto del badge tiene su pulso premium");
  assert.match(src, /<span className="ix-time-dot" aria-hidden="true" \/>/, "el badge monta su punto pulsante junto al tiempo");
});

test("pageShellHasRoundedBorderAndCardsAreNotPlainAtRest", () => {
  assert.match(src, /className="ix-page mx-auto max-w-6xl /, "la carcasa .ix-page es ancha para que el contenido respire");
  assert.match(css, /\.ix-page \{[^}]*border-radius: 2rem;/, ".ix-page tiene radio de borde amplio y bonito");
  assert.match(css, /\.ix-page \{[^}]*overflow: clip;/, ".ix-page recorta el resplandor a su radio");
  assert.match(css, /\.ix-page \{[^}]*inset 0 0 0 1px var\(--border\)/, ".ix-page lleva su borde perimetral");
  assert.match(
    css,
    /\.ix-row::before \{[^}]*--shadow-soft\)/,
    "la tarjeta ya pinta superficie y sombra suave en reposo (sin hover)",
  );
  assert.doesNotMatch(css, /\.ix-row::before \{[^}]*opacity: 0;/, "la tarjeta ya no aparece solo al pasar el cursor");
  assert.match(css, /\.ix-row \{[^}]*margin-top: 0\.55rem;/, "cada tarjeta va separada de la anterior");
  assert.match(css, /\.ix-rail \{[^}]*opacity: 0\.5;/, "el riel de color es visible en reposo");
});

test("searchClearButtonDoesNotMoveOnHover", () => {
  assert.match(
    css,
    /\.ix-search button\.ix-clear:hover,\s*\n?\.ix-search button\.ix-clear:focus-visible \{ transform: translateY\(-50%\); \}/,
    "la «X» conserva su translateY(-50%) en hover/foco pese a la regla global de escala",
  );
});

test("allFormFiltersAreVisibleAndNeverClippedByTheSearchField", () => {
  assert.match(src, /\{forms\.map\(\(f\) => \(/, "se pinta un chip por cada formulario presente, sin recorte a los primeros");
  assert.doesNotMatch(src, /forms\.slice\(0, 6\)/, "ya no se limita la lista de filtros a 6 formularios");
  assert.match(css, /\.ix-filters \{[^}]*flex-wrap: wrap;/, "los chips fluyen en su espacio y saltan de línea");
  assert.match(css, /\.ix-filters \{[^}]*flex: 1 1 auto;/, "los filtros ocupan su propio espacio junto al buscador, sin invadirlo");
  assert.doesNotMatch(css, /\.ix-filters \{[^}]*overflow-x: auto;/, "sin scroll horizontal que corte los chips");
  assert.doesNotMatch(css, /\.ix-filters \{[^}]*mask-image:/, "sin máscara de desvanecido que oculte filtros");
  assert.match(css, /\.ix-search \{[^}]*width: 17\.5rem;/, "el buscador conserva su ancho fijo a la derecha");
});

test("cardInfoIsOrganizedInPrioritizedSegments", () => {
  assert.match(src, /className="min-w-0 flex-1 truncate font-semibold/, "el nombre se trunca sin empujar la insignia de verificado");
  assert.match(src, /<span className="ix-form" title=\{formTitle\}>/, "el formulario va en su píldora con el título completo al pasar el cursor");
  assert.match(src, /<span className="ix-mail" title=\{email\}>\{email\}<\/span>/, "el correo es un segmento propio cuando existe");
  assert.match(src, /<span className="ix-text" title=\{snippet \|\| undefined\}>\{snippet \|\| t\("noAnswers"\)\}<\/span>/, "el extracto se muestra siempre tras el correo, no solo si falta aquel");
  assert.match(css, /\.ix-form \{[^}]*border-radius: 999px;/, "el formulario se presenta como píldora");
  assert.match(css, /\.ix-text \{ flex: 1 1 0%;/, "el extracto ocupa el espacio restante y se trunca el último");
  assert.match(css, /@media \(max-width: 639px\) \{[\s\S]*?\.ix-mail, \.ix-sep-mail \{ display: none; \}/, "en móvil el correo cede el espacio al extracto");
});

test("responseDetailIsPremiumTimelineWithBulletSeparators", () => {
  assert.match(src, /style=\{\{ "--i": i \}\}/, "cada respuesta entra escalonada en la línea de tiempo");
  assert.match(src, /<div className="ix-ans-card min-w-0 flex-1">/, "cada respuesta va en su tarjeta");
  assert.match(src, /<div className="ix-ans-head">/, "pregunta y tipo comparten cabecera");
  assert.match(src, /<ul className="ix-bullets">/, "las selecciones múltiples son una lista de viñetas");
  assert.match(src, /<span className="ix-bullet-dot" aria-hidden="true" \/>/, "cada viñeta monta su punto");
  assert.match(css, /\.ix-ans-n \{[^}]*radial-gradient\(120% 120% at 30% 12%/, "el medallón numerado es una esfera en degradado del color primordial");
  assert.match(css, /\.ix-ans-halo \{/, "el medallón lleva su halo difuso");
  assert.match(css, /\.ix-ans-ring \{/, "el medallón lleva su anillo que se dibuja al entrar");
  assert.match(css, /\.ix-ans-beam::before \{/, "el haz rellena en degradado hasta el siguiente nodo");
  assert.match(css, /\.ix-ans-card \{[^}]*--shadow-soft\)/, "la tarjeta de respuesta tiene cuerpo en reposo");
  assert.match(css, /\.ix-bullet-dot \{/, "la viñeta de opción existe como pieza propia");
  assert.doesNotMatch(src, /data-state=/, "ningún medallón cambia por el estado de su respuesta");
  assert.doesNotMatch(css, /\[data-state="empty"\]/, "sin respuesta el medallón, el halo, el anillo y el haz conservan el mismo diseño bonito");
  assert.match(css, /\.ix-ans-rail \{/, "la columna del riel se estira hueco a hueco hasta el nodo siguiente");
  assert.match(css, /\.ix-ans-n::before \{/, "el nodo lleva su conector horizontal hasta la tarjeta");
});

test("sharedAnswerItemHasPremiumLeftIndexRail", () => {
  const shared = readFileSync(
    new URL("../src/components/responses/AnswerItem.jsx", import.meta.url),
    "utf8",
  );
  const sharedCss = readFileSync(
    new URL("../src/components/responses/answer-item.css", import.meta.url),
    "utf8",
  );

  assert.match(shared, /import "\.\/answer-item\.css";/, "el detalle por formulario importa sus estilos del riel");
  assert.match(shared, /<div className="ans-rail">/, "la tarjeta se divide con la columna índice izquierda");
  assert.match(shared, /<span className="ans-node">\{index \+ 1\}<\/span>/, "el nodo numerado vive en el riel, ya no flotando sobre la tarjeta");
  assert.doesNotMatch(shared, /ans-item--empty|data-state=/, "ningún medallón cambia por el estado de su respuesta");
  assert.doesNotMatch(sharedCss, /--empty/, "sin respuesta el nodo, la espina y el rombo conservan el mismo diseño");
  assert.match(sharedCss, /\.ans-node \{[^}]*background: linear-gradient\(135deg/, "el nodo usa el degradado de marca en capas");
  assert.match(sharedCss, /\.ans-node::before \{/, "el nodo lleva su conector hasta el divisor");
  assert.match(sharedCss, /\.ans-spine \{/, "la espina vertical desciende desde el nodo");
  assert.match(sharedCss, /\.ans-diamond \{/, "la espina cierra con su viñeta rombo en todos los nodos");
  assert.match(sharedCss, /@media \(prefers-reduced-motion: reduce\)/, "el movimiento del riel respeta reduced-motion");
});

test("responseSectionHasNoFixedUiTextsOutsideLanguageContext", () => {
  const ctx = readFileSync(new URL("../src/contexts/LanguageContext.jsx", import.meta.url), "utf8");
  const respDisplay = readFileSync(new URL("../src/lib/responseDisplay.js", import.meta.url), "utf8");
  const sharedAnswerItem = readFileSync(new URL("../src/components/responses/AnswerItem.jsx", import.meta.url), "utf8");
  const sharedAvatar = readFileSync(new URL("../src/components/ui/Avatar.jsx", import.meta.url), "utf8");
  const responsesPage = readFileSync(new URL("../src/pages/Responses.jsx", import.meta.url), "utf8");
  const backendInsights = readFileSync(new URL("../../../backend/services/insights.service.js", import.meta.url), "utf8");

  assert.doesNotMatch(respDisplay, /return value \? "Yes"/, "responseDisplay localiza Sí/No con t(yes/no)");
  assert.doesNotMatch(sharedAnswerItem, /return value \? "Yes"/, "AnswerItem compartido tampoco fija el Sí/No");
  assert.doesNotMatch(src, /return value \? "Yes"/, "el answerDisplay integrado localiza Sí/No");
  assert.match(src, /answerDisplay\(answer, t, question, language\)/, "el detalle pasa t, la pregunta y el idioma al formatear la respuesta");
  assert.match(sharedAnswerItem, /answerDisplay\(answer, t, question, language\)/, "el detalle por formulario pasa t, la pregunta y el idioma al formatear");
  assert.doesNotMatch(src, /Foto de /, "el Avatar integrado no fija el alt en español");
  assert.doesNotMatch(sharedAvatar, /Foto de /, "el Avatar compartido no fija el alt en español");
  assert.match(sharedAvatar, /t\("photoOf", \{ name \}\)/, "el alt usa la clave photoOf localizada");
  assert.match(ctx, /profilePhoto: "Profile photo"/, "clave profilePhoto en inglés");
  assert.match(ctx, /profilePhoto: "Foto de perfil"/, "clave profilePhoto en español");
  assert.doesNotMatch(responsesPage, /name \|\| "Anonymous"/, "Responses no fija «Anonymous»");
  assert.match(responsesPage, /name \|\| t\("anonymous"\)/, "Responses usa la clave anonymous");
  assert.doesNotMatch(responsesPage, /\|\| "Unknown"/, "Responses no fija «Unknown»");
  assert.match(responsesPage, /t\("unknownBrowser"\)/, "el respaldo de dispositivo usa unknownBrowser");
  assert.doesNotMatch(backendInsights, /"Untitled form"/, "el backend ya no fija el título de reserva");
  assert.match(src, /t\("untitledForm"\)/, "la bandeja muestra el título de reserva localizado");
});

test("respondentCardIsTheOnlyPagePieceStillImported", () => {
  assert.match(
    src,
    /import \{ RespondentCard \} from "\.\.\/components\/responses\/RespondentCard\.jsx";/,
    "RespondentCard se sigue importando (excepción pedida por el usuario)",
  );
  assert.match(
    src,
    /<RespondentCard response=\{active\} \/>/,
    "la ficha del respondente se sigue montando en el drawer",
  );
});

test("sharedUiFilesStillExistForTheRestOfTheSite", () => {
  for (const file of ["Input", "Avatar", "Feedback", "TimeBadge", "TimeAgo", "Drawer", "Button"]) {
    assert.ok(
      existsSync(new URL(`../src/components/ui/${file}.jsx`, import.meta.url)),
      `${file}.jsx sigue en components/ui (lo usan otras páginas)`,
    );
  }
  assert.ok(
    existsSync(new URL("../src/components/ui/Modal.tsx", import.meta.url)),
    "Modal.tsx sigue en components/ui",
  );
  assert.ok(
    existsSync(new URL("../src/components/responses/AnswerItem.jsx", import.meta.url)),
    "AnswerItem.jsx sigue en components/responses",
  );
  assert.ok(
    existsSync(new URL("../src/pages/Insights.jsx", import.meta.url)),
    "Insights.jsx sigue en pages",
  );
  assert.ok(
    existsSync(new URL("../src/feedback/overlay.ts", import.meta.url)),
    "feedback/overlay.ts sigue en su sitio",
  );
});
