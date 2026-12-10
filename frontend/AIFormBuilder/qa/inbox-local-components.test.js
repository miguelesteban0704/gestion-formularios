import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: TODA la estructura de la Bandeja de entrada vive en
 * `src/pages/Inbox.jsx`, excepto `RespondentCard` (a petición expresa del
 * usuario, sigue importado).
 *
 * Integrados localmente, con el mismo código y estilos de sus archivos
 * originales: `Input` (buscador), `Avatar`, `Skeleton`/`Badge`/
 * `EmptyState` (Feedback), `TimeAgo`/`TimeBadge`, `PageHeader`
 * (pages/Insights.jsx), `Drawer` con sus hooks de overlay
 * (feedback/overlay.ts) y constantes de z-index (Modal.tsx), `Button` y
 * `AnswerItem` con sus ayudantes `answerDisplay` (lib/responseDisplay.js)
 * y `copyText` (lib/clipboard.js). El fondo de cristal del drawer se
 * importa aquí desde `components/ui/crystal.css`, como hacía Drawer.jsx.
 *
 * Los archivos originales NO se borran: son primitivas compartidas con
 * el resto del sitio y siguen en su sitio.
 */

const src = readFileSync(
  new URL("../src/pages/Inbox.jsx", import.meta.url),
  "utf8",
);

test("inboxDefinesItsFeedComponentsLocally", () => {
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
  for (const def of [
    /const baseField =/,
    /const Input = forwardRef\(function Input\(/,
    /function Avatar\(\{/,
    /function Skeleton\(\{/,
    /const BADGE_VARIANTS = \{/,
    /function Badge\(\{/,
    /function EmptyState\(\{/,
    /function TimeAgo\(\{/,
    /function TimeBadge\(\{/,
    /function PageHeader\(\{/,
    /const FOCUSABLE =/,
    /function useFocusTrap\(/,
    /function useBodyScrollLock\(/,
    /function useEscapeKey\(/,
    /const MODAL_Z = "var\(--z-modal, 60\)";/,
    /const BACKDROP_Z = "var\(--z-modal-backdrop, 50\)";/,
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
    /<PageHeader icon=\{InboxIcon\} title=\{t\("inbox"\)\}/,
    /<Input value=\{searchInput\}/,
    /<Avatar name=\{name\} color=\{r\.formColor\} \/>/,
    /<Skeleton key=\{i\} className="h-20 rounded-2xl" \/>/,
    /<Badge variant="brand">\{r\.formTitle\}<\/Badge>/,
    /<EmptyState/,
    /<TimeBadge date=\{r\.submittedAt\} \/>/,
    /<Drawer/,
    /<Button variant="secondary" size="sm"/,
    /<AnswerItem index=\{active\.answers\.indexOf\(a\)\}/,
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
    /border-brand-500\/30 bg-brand-500 text-white/,
    "el TimeBadge conserva sus clases de estilo originales",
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
