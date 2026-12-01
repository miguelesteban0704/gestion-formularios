import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button.jsx";
import { Logo } from "../components/Logo.jsx";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useRoleT } from "../lib/roleI18n.js";
import { siteHomePath } from "../lib/roles.js";
import "./not-found.css";

/* «Campo vacío» v2: el 404 es un formulario al que le falta un campo. El «0»
   es una zona de suelta y el bloque que flota sobre ella SE PUEDE ARRASTRAR
   hasta dentro (lo único memorable). Alrededor: retícula que reacciona al
   puntero, suelo en perspectiva, campos fantasma y una tarjeta de cristal con
   inclinación sutil. Todo lo decorativo es aria-hidden; el contenido real
   (título, ruta, acciones) es texto normal y funciona sin ratón ni JS de
   efectos. Estilos en `not-found.css` (prefijo `nf-`). */

/* Aro del «0»: trazo punteado que gira + trazo continuo que se dibuja una vez.
   `pathLength=1` normaliza la longitud para animar `stroke-dashoffset`. */
function DropZone() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle className="nf-ring-fill" cx="50" cy="50" r="42" />
      <circle
        className="nf-ring-dash"
        cx="50"
        cy="50"
        r="46"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="0.1 5.6"
        opacity="0.6"
      />
      <circle
        className="nf-ring-draw"
        cx="50"
        cy="50"
        r="42"
        pathLength="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        transform="rotate(-90 50 50)"
      />
    </svg>
  );
}

/* Asa de arrastre (2×3 puntos): lo que dice «esto se puede mover». */
function GripIcon() {
  return (
    <svg viewBox="0 0 12 16" fill="currentColor" aria-hidden="true" focusable="false">
      <circle cx="3.5" cy="3" r="1.3" />
      <circle cx="8.5" cy="3" r="1.3" />
      <circle cx="3.5" cy="8" r="1.3" />
      <circle cx="8.5" cy="8" r="1.3" />
      <circle cx="3.5" cy="13" r="1.3" />
      <circle cx="8.5" cy="13" r="1.3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="m3 8.5 3.2 3L13 4.5" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.8" />
      <path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
    </svg>
  );
}

/* Campos fantasma del fondo: wireframes de lo que nadie llegó a colocar. */
const GHOSTS = [
  { kind: "input", x: "5%", y: "13%", r: "-6deg", d: "-1s" },
  { kind: "toggle", x: "77%", y: "17%", r: "5deg", d: "-3s" },
  { kind: "check", x: "8%", y: "60%", r: "4deg", d: "-5s" },
  { kind: "rating", x: "78%", y: "56%", r: "-4deg", d: "-2s" },
  { kind: "select", x: "68%", y: "79%", r: "3deg", d: "-4s" },
];

function Ghost({ kind }) {
  switch (kind) {
    case "toggle":
      return (
        <div className="nf-g-row">
          <i className="nf-g-bar" />
          <i className="nf-g-toggle" />
        </div>
      );
    case "check":
      return (
        <>
          <div className="nf-g-row"><i className="nf-g-check" /><i className="nf-g-bar" /></div>
          <div className="nf-g-row"><i className="nf-g-check" /><i className="nf-g-bar" /></div>
        </>
      );
    case "rating":
      return (
        <>
          <i className="nf-g-bar" />
          <i className="nf-g-dots" />
        </>
      );
    case "select":
      return (
        <>
          <i className="nf-g-bar" />
          <i className="nf-g-box nf-g-select" />
        </>
      );
    default:
      return (
        <>
          <i className="nf-g-bar" />
          <i className="nf-g-box" />
        </>
      );
  }
}

const centro = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

export default function NotFound() {
  const { t, language } = useLanguage();
  /* `backToSite` vive en el diccionario de roles, no en el general: pedirlo
     con `t()` pintaba la clave cruda en el botón. */
  const rt = useRoleT();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  /* Sin cuenta real (sin sesión o invitado) la vuelta es al SITIO: al panel
     solo vuelve quien de verdad tiene panel. */
  const destino = siteHomePath(user, language);
  const alSitio = destino === "/";

  /* Textos propios de esta página con ternarios inline (como `AccessLogin`),
     para no tocar el diccionario global. */
  const es = String(language).startsWith("es");
  const labelRuta = es ? "Ruta solicitada" : "Requested route";
  const labelCampo = es ? "campo vacío" : "empty field";
  const labelListo = es ? "¡colocado!" : "placed!";
  const labelAtras = es ? "Volver atrás" : "Go back";
  const labelCopiar = es ? "Copiar ruta" : "Copy route";
  const labelCopiada = es ? "Ruta copiada" : "Route copied";
  const ayudaRuta = es
    ? "Esta ruta no existe. Revisa que esté bien escrita o vuelve al inicio."
    : "This route doesn't exist. Check the spelling or head back home.";
  const pista = es ? "Arrastra el bloque hasta el 0" : "Drag the block into the 0";
  const pistaListo = es
    ? "Listo: ya no falta ningún campo… salvo la página."
    : "Done: no field is missing now… except the page.";
  const pie = es
    ? "Tranquilo: ninguna respuesta se perdió en esta búsqueda."
    : "Relax: no responses were harmed in this search.";

  /* La ruta que falló, tal cual la escribió la persona (React la escapa). */
  const rutaPedida = `${location.pathname}${location.search}`;

  /* React Router guarda el índice de la entrada en `history.state.idx`: con 0
     no hay a dónde volver (se abrió el enlace en una pestaña nueva). */
  const puedeVolver = (window.history.state?.idx ?? 0) > 0;

  const [estado, setEstado] = useState("idle"); // idle | drag | done
  const [rafaga, setRafaga] = useState(0);
  const [copiado, setCopiado] = useState(false);
  const rootRef = useRef(null);
  const cardRef = useRef(null);
  const zeroRef = useRef(null);
  const wrapRef = useRef(null);
  const drag = useRef(null);
  const timer = useRef(0);

  /* Puntero: foco, retícula viva, paralaje de los dígitos e inclinación de la
     tarjeta. Solo con ratón y sin «reducir movimiento»; un fotograma por
     tanda de eventos. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !window.matchMedia) return undefined;
    const ok = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!ok.matches) return undefined;
    let raf = 0;
    let ev = null;
    const pintar = () => {
      raf = 0;
      if (!ev) return;
      const r = root.getBoundingClientRect();
      const px = ev.clientX - r.left;
      const py = ev.clientY - r.top;
      root.style.setProperty("--mx", `${px}px`);
      root.style.setProperty("--my", `${py}px`);
      root.style.setProperty("--rx", ((px / r.width - 0.5) * 2).toFixed(3));
      root.style.setProperty("--ry", ((py / r.height - 0.5) * 2).toFixed(3));
      root.style.setProperty("--spot", "1");
      const c = cardRef.current?.getBoundingClientRect();
      if (c) {
        cardRef.current.style.setProperty("--cx", `${ev.clientX - c.left}px`);
        cardRef.current.style.setProperty("--cy", `${ev.clientY - c.top}px`);
      }
    };
    const mover = (e) => {
      ev = e;
      if (!raf) raf = requestAnimationFrame(pintar);
    };
    const salir = () => {
      ev = null;
      root.style.setProperty("--rx", "0");
      root.style.setProperty("--ry", "0");
      root.style.setProperty("--spot", "0");
    };
    root.addEventListener("pointermove", mover);
    root.addEventListener("pointerleave", salir);
    return () => {
      root.removeEventListener("pointermove", mover);
      root.removeEventListener("pointerleave", salir);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  /* ¿El bloque está sobre la zona de suelta? (centro dentro del aro) */
  const dentro = () => {
    const w = wrapRef.current;
    const z = zeroRef.current;
    if (!w || !z) return false;
    const zr = z.getBoundingClientRect();
    const a = centro(w.getBoundingClientRect());
    const b = centro(zr);
    return Math.hypot(a.x - b.x, a.y - b.y) < zr.width * 0.4;
  };

  const agarrar = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const wrap = wrapRef.current;
    const zero = zeroRef.current;
    if (!wrap || !zero) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    /* Desplazamiento actual respecto a su sitio de maquetación: así no hay
       salto al agarrarlo ni desde el reposo ni desde «colocado». */
    const w = centro(wrap.getBoundingClientRect());
    const z = centro(zero.getBoundingClientRect());
    const ox = w.x - z.x;
    const oy = w.y - z.y;
    wrap.style.translate = `${ox}px ${oy}px`;
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox, oy };
    setEstado("drag");
  };

  const arrastrar = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    wrapRef.current.style.translate = `${d.ox + e.clientX - d.sx}px ${d.oy + e.clientY - d.sy}px`;
    zeroRef.current.dataset.over = dentro() ? "1" : "0";
  };

  const soltar = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const acierto = e.type !== "pointercancel" && dentro();
    wrapRef.current.style.translate = "";
    zeroRef.current.dataset.over = "0";
    if (acierto) {
      setEstado("done");
      setRafaga((n) => n + 1);
    } else {
      setEstado("idle");
    }
  };

  const copiarRuta = async () => {
    try {
      await navigator.clipboard.writeText(rutaPedida);
      setCopiado(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopiado(false), 1800);
    } catch {
      /* Sin permiso de portapapeles: la ruta sigue visible y seleccionable. */
    }
  };

  return (
    /* Sin `min-h-screen`: la página ya vive dentro del armazón (que aporta su
       propia altura); usar 100vh aquí duplicaba el scroll y descolocaba el
       diseño del sitio. */
    <main ref={rootRef} className="nf-root animate-page-enter bg-app" data-state={estado}>
      <div className="nf-bg" aria-hidden="true">
        <div className="nf-aura" />
        <div className="nf-grid" />
        <div className="nf-grid-hot" />
        <div className="nf-spot" />
        <div className="nf-floor" />
        <div className="nf-grain" />
        {GHOSTS.map((g) => (
          <div
            key={g.kind}
            className="nf-ghost"
            style={{ "--x": g.x, "--y": g.y, "--r": g.r, "--d": g.d }}
          >
            <Ghost kind={g.kind} />
          </div>
        ))}
      </div>

      <Logo size={40} />

      <p className="nf-hint" aria-hidden="true">
        {estado === "done" ? pistaListo : pista}
      </p>

      <div className="nf-stage" aria-hidden="true">
        <span className="nf-digit">4</span>
        <span className="nf-zero" ref={zeroRef} data-over="0">
          <DropZone />
          <span className="nf-chip-wrap" ref={wrapRef}>
            <span className="nf-chip-float">
              <span
                className="nf-chip"
                onPointerDown={agarrar}
                onPointerMove={arrastrar}
                onPointerUp={soltar}
                onPointerCancel={soltar}
              >
                {estado === "done" ? <CheckIcon /> : <GripIcon />}
                {estado === "done" ? labelListo : labelCampo}
              </span>
            </span>
          </span>
          {rafaga > 0 && (
            <span key={rafaga} className="nf-burst">
              <i />
              <i />
            </span>
          )}
        </span>
        <span className="nf-digit">4</span>
      </div>

      <section ref={cardRef} className="nf-card" aria-labelledby="nf-title">
        <span className="nf-edge" aria-hidden="true" />
        <h1 id="nf-title" className="nf-title">
          {t("pageNotFound")}
        </h1>
        <p className="nf-desc">{t("pageNotFoundDescription")}</p>

        <div className="nf-route" role="group" aria-labelledby="nf-route-label">
          <p id="nf-route-label" className="nf-route-label">
            {labelRuta}
          </p>
          <div className="nf-route-field">
            <span className="nf-route-dot" aria-hidden="true" />
            <code className="nf-route-path" title={rutaPedida}>
              {rutaPedida}
            </code>
            <span className="nf-route-badge" aria-hidden="true">
              404
            </span>
            <button
              type="button"
              className="nf-copy"
              onClick={copiarRuta}
              data-copied={copiado}
              aria-label={labelCopiar}
              title={labelCopiar}
            >
              {copiado ? <CheckIcon /> : <CopyIcon />}
            </button>
          </div>
          <p className="nf-route-help">{ayudaRuta}</p>
          <span className="nf-sr" role="status">
            {copiado ? labelCopiada : ""}
          </span>
        </div>

        {/* Sin cuenta real el destino es EL SITIO, no el panel (que pediría IDP). */}
        <div className="nf-actions">
          <Link to={destino}>
            <Button size="lg" className="w-full">
              {alSitio ? rt("backToSite") : t("backToDashboard")}
            </Button>
          </Link>
          {puedeVolver && (
            <button type="button" className="nf-back" onClick={() => navigate(-1)}>
              {labelAtras}
            </button>
          )}
        </div>

        <p className="nf-foot">{pie}</p>
      </section>
    </main>
  );
}
