import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils.js";
import { Logo } from "../Logo.jsx";
import { PasswordToggle } from "../ui/PasswordToggle.jsx";
import { LanguageSwitcher } from "../ui/LanguageSwitcher.jsx";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { Building2, Lock, UserRound } from "lucide-react";

/* ────────────────────────────────────────────────────────────────────────
   AuthCard — «Credencial viva» de la puerta de acceso `/a/:slug`.

   La tarjeta ES la credencial del rol con el que entras. Cada rol trae su
   propio mundo (escenario animado + medallón + sello + bordes), todo teñido
   solo con `--color-brand-*` (el acento cambia en vivo; nada de hex):

   · entity_admin → «Gestor de Entidad»: la entidad es la raíz de una
     estructura. Un árbol organizativo crece desde el sello (departamentos
     hexagonales → miembros), con pulsos de luz recorriendo cada rama,
     marco de esquinas institucional y medallón hexagonal con un edificio.
   · form_creator → «Gestor de Formularios»: un lienzo de constructor en
     vivo. Un campo se escribe con cursor, una lista marca casillas y un
     puntero arrastra un bloque nuevo a su zona de suelta (con destello de
     IA). Medallón de documento, zona de suelta punteada al enfocar un campo.

   Contrato intacto: mismas props `{ eyebrow, title, subtitle, role, entity,
   children, footer }` y `AuthField` con la misma API; `AccessLogin` no cambia.
   Todo el estilo vive en `index.css` (clases `auth-*` y `ac-*`).
   ──────────────────────────────────────────────────────────────────────── */

// Rol → variante visual + textos ES/EN. Un rol desconocido cae en «entidad»
// (igual que antes caía en `gestor_entidad`).
const ROLES = {
  entity_admin: {
    kind: "entity",
    image: "gestor_entidad",
    es: { label: "Gestor de Entidad", workspace: "Entidad", roleWord: "Rol" },
    en: { label: "Entity Manager", workspace: "Entity", roleWord: "Role" },
  },
  form_creator: {
    kind: "form",
    image: "gestor_formularios",
    es: { label: "Gestor de Formularios", workspace: "Espacio de trabajo", roleWord: "Rol" },
    en: { label: "Form Manager", workspace: "Workspace", roleWord: "Role" },
  },
  super_admin: {
    kind: "entity",
    image: "super_administrador",
    es: { label: "Super Admin", workspace: "Plataforma", roleWord: "Rol" },
    en: { label: "Super Admin", workspace: "Platform", roleWord: "Role" },
  },
};

// Iniciales del sello: «Universidad de Sevilla» → «US» (ignora conectores).
function initials(name = "") {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const strong = words.filter((w) => w.length > 2);
  const pick = strong.length >= 2 ? strong : words;
  if (pick.length === 1) return pick[0].slice(0, 2).toUpperCase();
  return (pick[0][0] + pick[1][0]).toUpperCase();
}

/* Hexágono de radio r centrado en (0,0), para los nodos de departamento. */
const HEX = (r) =>
  [
    [0, -r],
    [r * 0.866, -r / 2],
    [r * 0.866, r / 2],
    [0, r],
    [-r * 0.866, r / 2],
    [-r * 0.866, -r / 2],
  ]
    .map((p) => p.join(","))
    .join(" ");

/* ── Escenario · Entidad ───────────────────────────────────────────────
   Raíz abajo al centro (queda tapada por el medallón) → 3 departamentos →
   9 miembros. Las ramas se dibujan al cargar y luego las recorre un pulso. */
const E_ROOT = [210, 152];
const E_HUBS = [
  [110, 106],
  [210, 94],
  [310, 106],
];
const E_LEAVES = [
  [44, 76, 0],
  [88, 60, 0],
  [136, 74, 0],
  [176, 68, 1],
  [210, 60, 1],
  [244, 68, 1],
  [284, 74, 2],
  [332, 60, 2],
  [376, 76, 2],
];
const branch = (x1, y1, x2, y2) => {
  const my = (y1 + y2) / 2;
  return `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
};

function EntityScene() {
  return (
    <svg className="ac-scene" viewBox="0 0 420 150" preserveAspectRatio="xMidYMid slice" focusable="false">
      {/* Anillos de radar alrededor del sello. */}
      <g className="ac-e-rings">
        <circle cx={E_ROOT[0]} cy={E_ROOT[1]} r="56" />
        <circle cx={E_ROOT[0]} cy={E_ROOT[1]} r="112" />
        <circle cx={E_ROOT[0]} cy={E_ROOT[1]} r="172" />
      </g>

      {/* Ramas: raíz → departamentos. */}
      {E_HUBS.map(([hx, hy], i) => {
        const d = branch(E_ROOT[0], E_ROOT[1] - 8, hx, hy + 8);
        return (
          <g key={`h${i}`} style={{ "--i": i }}>
            <path className="ac-e-edge ac-e-edge--hub" d={d} pathLength="1" />
            <path className="ac-e-pulse" d={d} pathLength="100" style={{ "--d": `${1.5 + i * 0.5}s` }} />
          </g>
        );
      })}

      {/* Ramas: departamentos → miembros. */}
      {E_LEAVES.map(([lx, ly, h], i) => {
        const [hx, hy] = E_HUBS[h];
        const d = branch(hx, hy - 8, lx, ly + 4);
        return (
          <g key={`l${i}`} style={{ "--i": i + 3 }}>
            <path className="ac-e-edge" d={d} pathLength="1" />
            <path className="ac-e-pulse" d={d} pathLength="100" style={{ "--d": `${2.4 + i * 0.37}s` }} />
          </g>
        );
      })}

      {/* Departamentos (hexágonos). */}
      {E_HUBS.map(([hx, hy], i) => (
        <g key={`n${i}`} transform={`translate(${hx} ${hy})`}>
          <g className="ac-e-pop" style={{ "--i": i + 1 }}>
            <polygon className="ac-e-hex-halo" points={HEX(12.5)} />
            <polygon className="ac-e-hex" points={HEX(8.5)} />
            <circle className="ac-e-hex-dot" r="2.1" />
          </g>
        </g>
      ))}

      {/* Miembros (puntos con anillo que late). */}
      {E_LEAVES.map(([lx, ly], i) => (
        <g key={`m${i}`} transform={`translate(${lx} ${ly})`}>
          <g className="ac-e-pop" style={{ "--i": i + 4 }}>
            <circle className="ac-e-leaf-ring" r="7" style={{ "--d": `${0.4 + i * 0.45}s` }} />
            <circle className="ac-e-leaf" r="3.5" />
          </g>
        </g>
      ))}
    </svg>
  );
}

/* ── Escenario · Formularios ───────────────────────────────────────────
   Dos tarjetas de constructor (campo de texto con cursor · lista de
   casillas), una zona de suelta arriba y un puntero que arrastra un bloque
   nuevo hasta ella. Enlaces punteados las conectan con el medallón. */
function FormScene() {
  return (
    <svg className="ac-scene" viewBox="0 0 420 150" preserveAspectRatio="xMidYMid slice" focusable="false">
      {/* Enlaces punteados hacia el medallón. */}
      <path className="ac-f-link" d="M150 94 C172 118 190 128 200 140" />
      <path className="ac-f-link ac-f-link--r" d="M270 94 C248 118 230 128 220 140" />
      <path className="ac-f-link ac-f-link--c" d="M210 78 L210 128" />

      {/* Tarjeta izquierda: campo de texto. */}
      <g transform="translate(24 54)">
        <g className="ac-f-rise" style={{ "--i": 0 }}>
          <rect className="ac-f-card" width="124" height="72" rx="12" />
          <rect className="ac-f-ink" x="13" y="12" width="38" height="4.5" rx="2.2" />
          <rect className="ac-f-field" x="13" y="23" width="98" height="19" rx="6.5" />
          <rect className="ac-f-type" x="19" y="31" width="62" height="3.2" rx="1.6" />
          <rect className="ac-f-caret" x="19" y="27.2" width="1.6" height="10.6" rx="0.8" />
          <rect className="ac-f-btn" x="13" y="51" width="46" height="11" rx="5.5" />
          <rect className="ac-f-ink ac-f-ink--soft" x="66" y="54" width="30" height="4.5" rx="2.2" />
        </g>
      </g>

      {/* Tarjeta derecha: casillas que se marcan en cadena. */}
      <g transform="translate(272 54)">
        <g className="ac-f-rise" style={{ "--i": 1 }}>
          <rect className="ac-f-card" width="124" height="82" rx="12" />
          <rect className="ac-f-ink" x="13" y="12" width="44" height="4.5" rx="2.2" />
          {[0, 1, 2].map((r) => (
            <g key={r} transform={`translate(13 ${27 + r * 18})`}>
              <rect className="ac-f-box" width="11.5" height="11.5" rx="3.6" />
              <path className="ac-f-tick" d="M2.9 6.2 5.2 8.5 9 3.9" style={{ "--k": r }} />
              <rect className="ac-f-ink" x="19" y="3.6" width={[54, 40, 62][r]} height="4.4" rx="2.2" />
            </g>
          ))}
        </g>
      </g>

      {/* Zona de suelta + bloque fantasma. */}
      <g className="ac-f-rise" style={{ "--i": 2 }}>
        <rect className="ac-f-slot" x="166" y="50" width="88" height="28" rx="9" />
        <g className="ac-f-ghost">
          <rect x="172" y="56" width="76" height="16" rx="6" />
          <path d="M180.5 64h7M184 60.5v7" />
          <rect className="ac-f-ink" x="194" y="62" width="38" height="4" rx="2" />
        </g>
      </g>

      {/* Puntero que arrastra. */}
      <g className="ac-f-cursor">
        <path d="M0 0 0 14.5 3.8 11.2 6.3 17 8.7 16 6.2 10.3 11 10.1Z" />
        <circle className="ac-f-click" r="7" cx="1" cy="1" />
      </g>
    </svg>
  );
}

/* ── Medallón del rol ──────────────────────────────────────────────────
   Entidad: hexágono + edificio institucional. Formularios: cuadrado
   redondeado + documento con destello de IA. El aro cónico gira. */
function Medal({ kind }) {
  return (
    <span className="ac-medal-wrap" aria-hidden="true">
      <span className="ac-medal" data-kind={kind}>
        <span className="ac-medal-halo" />
        <span className="ac-medal-ring" />
        <span className="ac-medal-core">
          <svg viewBox="0 0 24 24" className="ac-medal-glyph" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {kind === "entity" ? (
              <>
                <path d="M3.5 9.2 12 4l8.5 5.2" />
                <path d="M5.5 11.5v6M9.8 11.5v6M14.2 11.5v6M18.5 11.5v6" />
                <path d="M3.5 20.2h17" />
              </>
            ) : (
              <>
                <path d="M7 3.2h6.6l4.2 4.2v11.6a1.2 1.2 0 0 1-1.2 1.2H7a1.2 1.2 0 0 1-1.2-1.2V4.4A1.2 1.2 0 0 1 7 3.2Z" />
                <path d="M13.6 3.4v4.2h4.2" />
                <path d="M9 11.4h6M9 14.4h6M9 17.4h3.2" />
                <path d="M19.6 1.8v3.2M18 3.4h3.2" />
              </>
            )}
          </svg>
        </span>
      </span>
    </span>
  );
}

export function AuthCard({ eyebrow, title, subtitle, role, entity, children, footer }) {
  const { language } = useLanguage();
  const es = language !== "en";
  const cfg = ROLES[role] || ROLES.entity_admin;
  const { kind } = cfg;
  const copy = es ? cfg.es : cfg.en;
  const cardRef = useRef(null);

  // Fondo de imagen por rol e idioma (sin cambios).
  const imageFileName = language === "en" ? `${cfg.image}(English).png` : `${cfg.image}.png`;
  const authPhotoUrl = `url("/${imageFileName}")`;

  const entityName = entity?.name ? String(entity.name) : "";
  const seal = initials(entityName);

  // Reactividad al puntero: foco de luz especular + paralaje del escenario.
  // Solo escribe variables CSS (cero re-renders). Sin movimiento reducido.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let frame = 0;
    let last = null;
    const clamp = (n) => Math.min(1, Math.max(-1, n));
    const flush = () => {
      frame = 0;
      if (!last) return;
      const r = card.getBoundingClientRect();
      const x = (last.x - r.left) / r.width;
      const y = (last.y - r.top) / r.height;
      card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      card.style.setProperty("--px", clamp((x - 0.5) * 2).toFixed(3));
      card.style.setProperty("--py", clamp((y - 0.5) * 2).toFixed(3));
    };
    const onMove = (e) => {
      if (e.pointerType === "touch") return;
      last = { x: e.clientX, y: e.clientY };
      if (!frame) frame = window.requestAnimationFrame(flush);
    };
    const onLeave = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      last = null;
      ["--mx", "--my", "--px", "--py"].forEach((p) => card.style.removeProperty(p));
    };
    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", onLeave);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div className="auth-stage bg-app" data-role-kind={kind}>
      {/* Fondo de imagen por rol e idioma */}
      <div className="auth-photo" style={{ "--auth-photo": authPhotoUrl }} aria-hidden="true" />
      <div className="auth-vignette" aria-hidden="true" />
      <div className="auth-aura" aria-hidden="true" />

      <LanguageSwitcher className="absolute right-5 top-5 z-20" />

      <div className="ac-shell">
        <div ref={cardRef} className="auth-card ac-card" data-kind={kind}>
          <span className="auth-card-glow" aria-hidden="true" />
          <span className="ac-spot" aria-hidden="true" />

          {/* Bordes con identidad de rol. */}
          {kind === "entity" ? (
            <>
              <span className="ac-brk ac-brk--tl" aria-hidden="true" />
              <span className="ac-brk ac-brk--tr" aria-hidden="true" />
              <span className="ac-brk ac-brk--bl" aria-hidden="true" />
              <span className="ac-brk ac-brk--br" aria-hidden="true" />
            </>
          ) : (
            <>
              <span className="ac-drop" aria-hidden="true" />
              <span className="ac-grip" aria-hidden="true" />
            </>
          )}

          {/* Cabecera: escenario del rol + etiqueta + medallón. */}
          <div className="ac-head">
            <div className="ac-hero" aria-hidden="true">
              {kind === "entity" ? <EntityScene /> : <FormScene />}
            </div>
            <div className="ac-ribbon">
              <span className="ac-pill">
                <span className="ac-pill-logo" aria-hidden="true">
                  <Logo showText={false} size={13} />
                </span>
                <span className="ac-pill-label">{copy.label}</span>
                <span className="ac-live" aria-hidden="true" />
              </span>
            </div>
            <Medal kind={kind} />
          </div>

          <div className="ac-id">
            {eyebrow && <p className="ac-eyebrow">{eyebrow}</p>}
            <h1 className="ac-title" style={{ fontFamily: "var(--font-display)" }}>
              {title}
            </h1>
            {subtitle && <p className="ac-sub">{subtitle}</p>}
          </div>

          {/* Credencial: sello de la entidad + rol (con muescas de ticket). */}
          <div className="ac-plate">
            <span className="ac-plate-stub">
              <span className="ac-seal" data-kind={kind}>
                {seal || (kind === "entity" ? <Building2 className="h-4 w-4" aria-hidden="true" /> : <UserRound className="h-4 w-4" aria-hidden="true" />)}
              </span>
            </span>
            <span className="ac-plate-info">
              <span className="ac-plate-kicker">{entityName ? copy.workspace : copy.roleWord}</span>
              <span className="ac-plate-name">{entityName || copy.label}</span>
              {entityName && (
                <span className="ac-plate-role">
                  <UserRound className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {copy.label}
                </span>
              )}
            </span>
          </div>

          <div className="ac-body">{children}</div>
          {footer && <div className="ac-footer">{footer}</div>}

          <p className="ac-secure">
            <Lock className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
            {es ? "Acceso protegido · sesiones con expiración" : "Protected access · expiring sessions"}
          </p>
        </div>
      </div>
    </div>
  );
}

/* Campo del formulario. Misma API que antes (label · icon · type ·
   placeholder · resto al <input>). El icono vive en una pastilla que se
   ilumina al enfocar y una línea de haz barre la base. */
export function AuthField({ label, icon: Icon, type = "text", placeholder, ...props }) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";

  // Placeholders por defecto según el tipo
  const defaultPlaceholder = isPassword ? "••••••••" : type === "email" ? "correo@ejemplo.com" : "Escribe aquí...";

  return (
    <label className="ac-field">
      <span className="ac-field-label">{label}</span>
      <span className="ac-field-box">
        {Icon && (
          <span className="ac-field-icon" aria-hidden="true">
            <Icon className="h-4 w-4" strokeWidth={1.7} />
          </span>
        )}
        <input
          type={isPassword && visible ? "text" : type}
          {...props}
          placeholder={placeholder || defaultPlaceholder}
          className={cn("auth-input py-3", Icon ? "pl-12 pr-3" : "px-4", isPassword && "pr-14")}
        />
        <span className="ac-field-beam" aria-hidden="true" />
        {isPassword && (
          <span className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center justify-center">
            <PasswordToggle visible={visible} onToggle={() => setVisible((v) => !v)} />
          </span>
        )}
      </span>
    </label>
  );
}
