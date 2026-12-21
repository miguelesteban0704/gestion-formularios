import { useId, useRef, useState, startTransition } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { canonicalPanelPath } from "../../lib/routes.js";

/* ────────────────────────────────────────────────────────────────────────
   LanguageSwitcher — concepto «Glass Pill».
   Una cápsula de cristal con dos opciones y una ficha deslizante que marca el
   idioma activo (se desplaza con un rebote suave). Cada opción lleva su
   bandera en un medallón circular; en escritorio (lg) también el código.

   Estilos en `language-switcher.css` (prefijo `ls-`): solo tokens del sistema
   (`--surface`, `--fg`, `--border`, `--color-brand-*`), claro/oscuro y
   `prefers-reduced-motion`. La lógica de idioma y de dirección NO cambia
   respecto a la versión anterior.
   ──────────────────────────────────────────────────────────────────────── */

/* Banderas (SVG). Los colores son los de las banderas — datos, no marca. */
function FlagEs() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect width="24" height="24" fill="#aa151b" />
      <rect y="6" width="24" height="12" fill="#f1bf00" />
    </svg>
  );
}

function FlagEn({ uid }) {
  /* Union Jack simplificada; el recorte cuadrado central (15 0 30 30) la deja
     lista para el medallón. */
  return (
    <svg viewBox="15 0 30 30" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`${uid}-t`}>
          <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
        </clipPath>
      </defs>
      <rect x="0" width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${uid}-t)`} stroke="#c8102e" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" strokeWidth="6" />
    </svg>
  );
}

const OPTIONS = [
  { id: "es", name: "Español", code: "Es" },
  { id: "en", name: "English", code: "En" },
];

export function LanguageSwitcher({ className = "" }) {
  const { language, changeLanguage, t } = useLanguage();
  const { state } = useLocation();
  const navigate = useNavigate();
  const uid = `ls${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const btnRefs = useRef({});
  /* Cuántas veces se ha elegido idioma desde este selector: el «pop» de la
     bandera que llega solo anima en un cambio real, no en el primer pintado. */
  const [moves, setMoves] = useState(0);

  const current = language === "es" || language === "en" ? language : null;

  /**
   * Cambiar de idioma cambia las palabras Y la dirección, y las dos cosas en el
   * mismo clic.
   *
   * Las dos se escriben de una en una y a propósito, porque son de naturalezas
   * distintas:
   *
   *  - El texto es estado de React: se cambia ya y se ve ya.
   *  - La dirección NO lo es. El enrutado la cambia con una transición, y en una
   *    página larga (la lista de formularios) su estado llegaba más de un
   *    segundo tarde: el texto ya estaba en español con la URL todavía en
   *    inglés. Escribir el historial aquí no espera a ningún repintado.
   *
   * Por eso se hacen las dos cosas, y en este orden. La barra de direcciones se
   * escribe primero porque es lo que la persona está mirando; el enrutado se
   * avisa después, en su tiempo, para que el enlace del menú marcado como
   * activo y las rutas siguientes no se queden con la dirección anterior.
   *
   * Para decidir a dónde hay que ir se lee `window.location` y no el `pathname`
   * del enrutado, que va por detrás: la barra de direcciones es la verdad.
   *
   * Fuera del panel (una página pública compartida, la puerta de acceso) no hay
   * alias que reescribir: `canonicalPanelPath` no devuelve nada y solo cambia el
   * texto, que es lo que debe pasar en un enlace que no depende del idioma.
   */
  const elegir = (siguiente) => {
    if (siguiente === language) return;
    // Cambiar el idioma de inmediato: la persona debe ver el texto en el nuevo
    // idioma sin esperar a la navegación. La navegación y la animación de la
    // bandera van en una transición no bloqueante.
    changeLanguage(siguiente);
    const destino = canonicalPanelPath(window.location.pathname + window.location.search, siguiente);
    if (!destino) return;
    window.history.replaceState(window.history.state, "", destino);
    startTransition(() => {
      navigate(destino, { replace: true, state });
      setMoves((n) => n + 1);
    });
  };

  /* Grupo de radio: flechas / Inicio / Fin cambian de idioma y mueven el foco. */
  const onKeyDown = (e) => {
    const keys = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1, Home: "first", End: "last" };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const i = OPTIONS.findIndex((o) => o.id === (current ?? "es"));
    const step = keys[e.key];
    const next =
      step === "first" ? 0 : step === "last" ? OPTIONS.length - 1 : (i + step + OPTIONS.length) % OPTIONS.length;
    const target = OPTIONS[next].id;
    elegir(target);
    btnRefs.current[target]?.focus();
  };

  return (
    <div
      className={cn("ls", className)}
      data-lang={current ?? "none"}
      role="radiogroup"
      aria-label={t("languageSelector")}
      onKeyDown={onKeyDown}
    >
      {/* Ficha deslizante: marca el idioma activo. */}
      <span className="ls-thumb" aria-hidden="true" />

      {OPTIONS.map((o) => {
        const active = current === o.id;
        return (
          <button
            key={o.id}
            ref={(el) => {
              btnRefs.current[o.id] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.name}
            lang={o.id}
            title={o.name}
            tabIndex={active || (!current && o.id === "es") ? 0 : -1}
            className="ls-opt"
            onClick={() => elegir(o.id)}
          >
            {/* La bandera que llega hace un «pop» (remontada con `key` para repetir). */}
            <span
              className="ls-flag"
              key={active && moves > 0 ? moves : "idle"}
              data-arrive={active && moves > 0 ? "true" : undefined}
              aria-hidden="true"
            >
              {o.id === "es" ? <FlagEs /> : <FlagEn uid={uid} />}
            </span>
            {/* Solo bandera en móvil/tablet; con código en escritorio (lg). */}
            <span className="ls-code" aria-hidden="true">
              {o.code}
            </span>
          </button>
        );
      })}
    </div>
  );
}
