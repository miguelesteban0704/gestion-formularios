import { useState, useEffect } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { Logo } from "../Logo.jsx";
import "./crystal.css";

export function Spinner({ className }) {
  return (
    <Loader2 className={cn("h-5 w-5 animate-spin text-brand-500 motion-reduce:animate-none", className)} />
  );
}

/**
 * Estado de carga de ruta · «Formulario que se escribe solo».
 *
 * Una tarjeta de cristal flotante (con dos fantasmas apilados detrás) cuyos
 * campos se dibujan, se rellenan y se marcan en bucle, mientras un haz de luz
 * la escanea y un cometa recorre su borde; aurora y anillo orbital de fondo.
 * Es lo que hace la app (formularios), no un spinner genérico, y comparte el
 * lenguaje de cristal del resto de overlays (`cr-orb`, `cr-chip`).
 *
 * Mismo contrato que antes: `label` opcional (por defecto `t("loading")`),
 * `role="status"` + `aria-live="polite"` + `aria-busy`. Todo el dibujo es
 * decorativo (`aria-hidden`); lo único que se anuncia es el rótulo. Los
 * estilos viven en `src/index.css` (bloque «PageLoader», clases `pl-*`) y con
 * `prefers-reduced-motion` la tarjeta se ve completa y quieta.
 */
export function PageLoader({ label, done = false, minDisplayMs = 1500 }) {
  const { t } = useLanguage();
  /* Se muestra al instante. `done` indica que la carga del padre ya terminó;
     el loader permanece al menos `minDisplayMs` (1.5s) para evitar parpadeos
     en cargas rapidas. Solo se oculta cuando `done` es true y ya paso el minimo. */
  const [mountedAt] = useState(Date.now());
  const [canHide, setCanHide] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setCanHide(true), minDisplayMs);
    return () => clearTimeout(timer);
  }, [minDisplayMs]);
  const elapsed = Date.now() - mountedAt;
  if (done && canHide) return null;
  return (
    <div className="pl-root" role="status" aria-live="polite" aria-busy="true">
      <div className="pl-stage" aria-hidden="true">
        <span className="pl-aurora pl-aurora--a" />
        <span className="pl-aurora pl-aurora--b" />
        <span className="pl-ring" />

        <div className="pl-stack">
          <span className="pl-ghost pl-ghost--back" />
          <span className="pl-ghost pl-ghost--mid" />

          <div className="pl-card">
            <span className="pl-comet" />
            <span className="pl-scan" />

            <div className="pl-head">
              <span className="pl-mark">
                <span
                  className="cr-orb text-white"
                  style={{ width: 26, height: 26, "--cr-orb": "var(--color-brand-500)" }}
                >
                  <Logo showText={false} size={13} />
                </span>
              </span>
              <span className="pl-bar" />
            </div>

            <div className="pl-field">
              <span className="pl-label" />
              <span className="pl-input">
                <span className="pl-typed" />
              </span>
            </div>

            <div className="pl-field">
              <span className="pl-label pl-label--b" />
              <span className="pl-opts">
                <span className="pl-opt">
                  <i style={{ opacity: 0 }} />
                </span>
                <span className="pl-opt is-pick">
                  <i />
                </span>
                <span className="pl-opt">
                  <i style={{ opacity: 0 }} />
                </span>
              </span>
            </div>

            <div className="pl-foot">
              <span className="pl-btn" />
              <span className="pl-check">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            </div>
          </div>
        </div>
      </div>

      <p className="cr-chip pl-label-chip" style={{ "--chip-tint": "var(--color-brand-500)" }}>
        {label || t("loading")}
        <span className="pl-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </p>
    </div>
  );
}

/* 🆕 Shimmer en vez de pulse: se siente "producto real" en dashboards */
export function Skeleton({ className }) {
  return (
    <div className={cn("skeleton-shimmer animate-shimmer rounded-lg", className)} />
  );
}

const BADGE_VARIANTS = {
  default:
    "border border-line bg-surface-2 text-ink-muted",
  brand:
    "bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200",
  green:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  amber:
    "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  gray:
    "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export function Badge({ variant = "default", className, children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        BADGE_VARIANTS[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-16 text-center",
        className
      )}
    >
      {Icon && (
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-900/30">
          <Icon className="h-7 w-7" />
        </div>
      )}
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm text-ink-muted">{description}</p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}