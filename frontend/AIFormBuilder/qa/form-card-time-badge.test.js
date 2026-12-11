import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: el tiempo relativo de las tarjetas de formularios (`FormCard`,
 * las de «Tus formularios» y Mis Formularios) lleva exactamente el mismo
 * badge que el de las tarjetas de respuestas de la bandeja de entrada:
 * la píldora tintada en el color primordial `.ix-time` de `inbox.css`
 * (degradado 17 %/7 %, brillo superior, borde de luz, sombra de color,
 * variante oscura aclarada y punto pulsante), espejada en
 * `form-card-time.css` con los mismos valores.
 *
 * Alcance: solo `FormCard`. La bandeja no cambia y el `TimeBadge`
 * compartido (píldora sólida de marca) queda intacto para el resto del
 * sitio. La única divergencia deliberada: en la tarjeta el badge no se
 * oculta en móvil (su ocultación <640 px en la bandeja obedece a la
 * fila de respuestas, no al badge).
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const formCard = read("components/forms/FormCard.jsx");
const formCardTimeCss = read("components/forms/form-card-time.css");
const inboxCss = read("pages/inbox.css");
const inbox = read("pages/Inbox.jsx");
const sharedTimeBadge = read("components/ui/TimeBadge.jsx");

const blockOf = (css, selector) => css.match(new RegExp(`${selector} \\{[^}]*\\}`))?.[0] ?? "";
const normalized = (rule) =>
  rule
    .replace(/\.form-card-time/g, ".@")
    .replace(/\.ix-time/g, ".@")
    .replace(/var\(--ix-primary\)/g, "#001eff")
    .replace(/\s+/g, " ")
    .trim();

test("formCardTimeBadgeMirrorsTheInboxBadgeExactly", () => {
  assert.equal(
    normalized(blockOf(formCardTimeCss, "\\.form-card-time")),
    normalized(blockOf(inboxCss, "\\.ix-time")),
    "la píldora de la tarjeta declara lo mismo que .ix-time (color primordial aparte)",
  );
  assert.equal(
    normalized(blockOf(formCardTimeCss, "\\.dark \\.form-card-time")),
    normalized(blockOf(inboxCss, "\\.dark \\.ix-time")),
    "la variante oscura coincide con la de la bandeja",
  );
  assert.match(formCardTimeCss, /animation: form-card-time-pulse 2\.4s ease-out infinite;/, "el anillo pulsa con el mismo ritmo que en la bandeja");
  assert.match(formCardTimeCss, /@keyframes form-card-time-pulse/, "el pulso tiene su keyframes");
  assert.match(formCardTimeCss, /\.form-card-time-dot::after \{/, "el anillo vive en un pseudo-elemento (rendimiento: ver form-card-performance)");
  assert.match(formCardTimeCss, /70% \{ transform: scale\(1\.9\); opacity: 0; \}/, "el anillo crece y se apaga con transform/opacity, sin repintar sombras");
  assert.match(formCardTimeCss, /@media \(prefers-reduced-motion: reduce\)/, "el movimiento se respeta: sin pulso ni transición");
});

test("formCardMountsTheBadgeWithItsPulsingDot", () => {
  assert.match(formCard, /import "\.\/form-card-time\.css";/, "FormCard carga su hoja del badge");
  assert.match(formCard, /import \{ TimeAgo \} from "\.\.\/ui\/TimeAgo\.jsx";/, "el texto sale del TimeAgo compartido");
  assert.doesNotMatch(formCard, /ui\/TimeBadge\.jsx|<TimeBadge[\s/>]/, "FormCard ya no usa el TimeBadge sólido compartido");
  assert.match(
    formCard,
    /<span className="form-card-time ml-auto">\s*<span className="form-card-time-dot" aria-hidden="true" \/>\s*<TimeAgo date=\{form\.updatedAt\} \/>/,
    "el pie de la tarjeta monta punto + tiempo relativo, como la fila de la bandeja",
  );
  assert.doesNotMatch(
    formCardTimeCss,
    /@media \(max-width: 639px\)[^}]*form-card-time[^}]*display: none/,
    "en la tarjeta el tiempo no se oculta en móvil",
  );
});

test("theBadgeHoverRidesTheCardLikeTheInboxRow", () => {
  assert.match(
    formCardTimeCss,
    /\.dashboard-nav-card:hover \.form-card-time,\s*\.dashboard-nav-card:focus-within \.form-card-time \{/,
    "al pasar el ratón (o enfocar dentro de) la tarjeta, el badge refuerza borde y sombra",
  );
  assert.match(formCardTimeCss, /inset 0 0 0 1px color-mix\(in srgb, #001eff 55%, transparent\)/, "el aro del hover es el del 55 % de la bandeja");
});

test("inboxAndTheSharedTimeBadgeStayUntouched", () => {
  assert.match(inbox, /<span className="ix-time-dot" aria-hidden="true" \/>/, "la bandeja conserva su badge");
  assert.match(inboxCss, /\.ix-time \{/, "la bandeja conserva su hoja");
  assert.doesNotMatch(sharedTimeBadge, /form-card-time/, "el TimeBadge compartido no se tiñe del nuevo diseño");
  assert.match(sharedTimeBadge, /bg-brand-500 text-white/, "el TimeBadge compartido sigue sólido para el resto del sitio");
});
