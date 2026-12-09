import { Link2 } from "lucide-react";
import { useRoleT } from "../../lib/roleI18n.js";
import { cn } from "../../lib/utils.js";
import { Tooltip } from "./Tooltip.jsx";

/**
 * Etiqueta de categoría del formulario: puerta abierta (Público), eslabón
 * (Privado, unlisted) o candado (Requiere autenticación, exige IDP), en outline
 * minimalista con iconos SVG. Píldora glassmorphism, tooltip accesible
 * y solo icono en móvil.
 *
 * El tooltip es el cristal del sistema (`Tooltip`, portal): el mismo
 * `cr-tooltip` "holograma HUD" de las tarjetas estadísticas, con su texto de
 * siempre (`publicTip`/`linkOnlyTip`/`privateTip`). Se usa la versión de
 * portal —y no la caja de `StatCard`— porque aquella se ancla a la tarjeta
 * entera y desde una píldora pequeña se estrecharía a su ancho o desbordaría
 * el borde de la pantalla; esta se mide, voltea y se sujeta al viewport. La
 * caja negra `.cat-tip` que vivía dentro del badge ha desaparecido.
 */
export function DoorOpenIcon({ className, strokeWidth = 1.7 }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 20V5.5A1.5 1.5 0 0 1 7.5 4h9A1.5 1.5 0 0 1 18 5.5V20" />
      <path d="M4 20h16" />
      <path d="M18 5.5 11.5 7.5v10L18 20" />
      <circle cx="13" cy="12.6" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function LockIcon({ className, strokeWidth = 1.7 }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} aria-hidden="true" focusable="false">
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      <rect x="6" y="11" width="12" height="9" rx="2" />
      <circle cx="12" cy="15" r="1.1" fill="currentColor" stroke="none" />
      <path d="M12 16v1.6" />
    </svg>
  );
}

const VARIANTS = {
  public: { className: "cat-public", icon: DoorOpenIcon, label: "publicOne", tip: "publicTip" },
  unlisted: { className: "cat-unlisted", icon: Link2, label: "linkOnlyOne", tip: "linkOnlyTip" },
  private: { className: "cat-private", icon: LockIcon, label: "privateOne", tip: "privateTip" },
};

/** Solo el icono de la visibilidad (para pills, listas y columnas). */
export function VisibilityIcon({ type = "public", className, strokeWidth }) {
  const Icon = (VARIANTS[type] || VARIANTS.public).icon;
  return <Icon className={className} strokeWidth={strokeWidth} />;
}

export function CategoryBadge({ type = "public", className }) {
  const rt = useRoleT();
  const variant = VARIANTS[type] || VARIANTS.public;
  const label = rt(variant.label);
  const tip = rt(variant.tip);
  const Icon = variant.icon;
  return (
    /* `className` va a la envoltura del portal (el span que abren los
       handlers), para que utilidades como `shrink-0` sigan rigiendo el
       tamaño del badge como flex item; la píldora conserva sus clases. */
    <Tooltip content={tip} side="bottom" maxWidth={260} className={className}>
      <span
        className={cn("cat-badge", variant.className)}
        tabIndex={0}
        aria-label={`${rt("category")}: ${label}`}
      >
        <Icon />
        <span className="cat-dot" aria-hidden="true" />
        <span className="cat-text">{label}</span>
      </span>
    </Tooltip>
  );
}
