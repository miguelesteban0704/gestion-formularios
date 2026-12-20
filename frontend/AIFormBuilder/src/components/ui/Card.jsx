import { useLayoutEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { CardSurface } from "./CardSurface.jsx";
import "./crystal.css";

/**
 * Tarjeta base del sitio. Antes escribía aquí su propio borde, su fondo y sus
 * sombras; ahora delega en `card-surface` (src/index.css) y en las capas de
 * `CardSurface`, igual que hacen el bento del panel y las tarjetas de métricas.
 * Un solo sitio decide cómo se ve una tarjeta.
 *
 * El `hover` se queda como prop porque los usages lo usan para el txn de un
 * par de sitios; el comportamiento de verdad (elevación, sombra, glow) ya lo
 * trae la utilidad, así que aquí solo se afina el recorrido.
 */
export function Card({ className, hover = false, spotlight = true, children, style, ...props }) {
  return (
    <div
      /* `spotlight={false}` es la salida explícita de las tarjetas de
         formulario que no llevan `dashboard-nav-card`/`form-card-lite`:
         conservan su superficie de siempre, sin halo, tilt ni entrada. En las
         demás el hover ya lo pinta `card-surface`, así que no se añade la
         utilidad antigua que competiría por `translate`. */
      className={cn(
        "card-surface",
        !spotlight && "card-surface--plain",
        hover && !spotlight && "hover:-translate-y-0.5",
        className,
      )}
      // Sin `backdrop-filter` aquí, y sí en el bento del panel y en las
      // tarjetas de métricas. Cada elemento con desenfoque de fondo es una raíz
      // de composición propia: con diez tarjetas no se nota, con una pantalla
      // llena de formularios sí, al desplazar. La rejilla lo compensa con un
      // fondo algo más opaco (`--card-bg`), que es el mismo resultado visual.
      // El `style` de quien llama se mezcla después para que su acento gane.
      style={{ "--card-backdrop": "none", ...style }}
      {...props}
    >
      <CardSurface />
      {children}
    </div>
  );
}

export function CardHeader({ className, ...props }) {
  return <div className={cn("p-5 pb-0", className)} {...props} />;
}

export function CardBody({ className, ...props }) {
  return <div className={cn("p-5", className)} {...props} />;
}

/**
 * Tooltip de la tarjeta de métrica. Antes llevaba su propio fondo —`bg-white/95`
 * en claro y `bg-slate-800/95` en oscuro— con un `border-slate-200` y una sombra
 * gris: el mismo cuadro que hoy pinta el sistema, pero congelado, y por tanto
 * sin rastro del color que el usuario eligió en Apariencia.
 *
 * Ahora delega en `cr-tooltip`, el mismo cristal que el modal y el toast, así que
 * el tinte sale de `--glass-chroma` → `--color-brand-*` y esta caja cambia con
 * el acento sola. También se va el par `text-slate-900 dark:text-slate-100` a
 * `text-fg`: son los mismos valores, pero escritos como el token que hace que el
 * texto siga al tema si algún día cambian.
 *
 * La caja no scrollea: sin `max-h` ni `overflow` —la altura la manda el
 * contenido—, así que nunca salen las barras interior.
 *
 * Tampoco se abre con el hover de la tarjeta: se abre solo cuando el ratón (o
 * el foco) está sobre el icono `Info` de `StatCard`, que pasa `open`. Antes
 * colgaba del `group-hover` de toda la tarjeta y aparecía al pasar por encima
 * de cualquier parte de ella.
 */
export function StatTooltip({ tooltip, open = false }) {
  // Los hooks van ANTES del `return null`. Con `if (!tooltip) return null`
  // primero, una tarjeta que pierde su tooltip entre dos renders dejaba de
  // llamar a los tres hooks: React no admite eso y tumba el árbol entero. Es un
  // fallo que solo aparece cuando el dato tarda en llegar, que es justo cuando
  // el tooltip se pasa sin `items` y se monta después.
  const tooltipRef = useRef(null);
  const [mobilePlacement, setMobilePlacement] = useState("below");

  useLayoutEffect(() => {
    const tooltipElement = tooltipRef.current;
    if (!tooltipElement || !window.matchMedia("(max-width: 639px)").matches) return;

    const cardRect = tooltipElement.parentElement?.getBoundingClientRect();
    const tooltipRect = tooltipElement.getBoundingClientRect();
    if (!cardRect) return;

    const spaceBelow = window.innerHeight - cardRect.bottom;
    const spaceAbove = cardRect.top;
    setMobilePlacement(spaceBelow < tooltipRect.height + 16 && spaceAbove > tooltipRect.height ? "above" : "below");
  }, [tooltip]);

  if (!tooltip) return null;

  const mobilePosition = mobilePlacement === "above"
    ? "bottom-full mb-3"
    : "top-full mt-3";

  return (
    <div
      role="tooltip"
      ref={tooltipRef}
      className={cn(
        "cr-tooltip pointer-events-none absolute left-0 right-0 z-[var(--z-tooltip)] w-auto p-4 text-left transition-all duration-200",
        mobilePosition,
        open
          ? "visible translate-y-0 opacity-100 sm:translate-y-0"
          : cn(
              "invisible opacity-0",
              mobilePlacement === "above" ? "translate-y-1 sm:translate-y-1" : "-translate-y-1 sm:translate-y-1",
            ),
        "sm:bottom-full sm:left-1/2 sm:right-auto sm:top-auto sm:mb-3 sm:mt-0 sm:w-[min(22rem,calc(100vw-2rem))] sm:-translate-x-1/2"
      )}
    >
      <span className="cr-hairline" aria-hidden="true" />
      <p className="text-sm font-semibold text-fg">{tooltip.title}</p>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">{tooltip.description}</p>
      {/* El separador y la lista solo se pintan si hay lista: `items` es
          opcional en la API y todos los usos actuales lo pasan, pero un
          tooltip con solo título y descripción no debe romper la página. */}
      {tooltip.items?.length > 0 && (
        <div className="cr-tooltip-rule mt-3 space-y-1.5 pt-3 text-xs text-ink-muted">
          {tooltip.items.map((item) => (
            <div key={item.label} className="flex items-start justify-between gap-4">
              <span className="min-w-0 break-words">{item.label}</span>
              <strong className="min-w-0 break-words text-right font-semibold text-fg">{item.value}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sublabel, tooltip, className }) {
  // Sin variantes de acento: todas las tarjetas estadísticas llevan el color
  // primordial del sitio (`--color-brand-600`, el mismo tinte que ya usaba la
  // variante `brand`). Es lo que tiñe el mesh, el filo, el aura y el destello
  // de `card-surface` vía `--card-accent`, más el fondo del icono. Antes cada
  // tarjeta pintaba un tono distinto (green/amber/pink/blue/violet) con hex
  // escrito a fuego; la variación se retira aquí, en un solo sitio, igual que
  // hace `StatTile` en AdminKit. El relieve del icono lo pone `card-icon`,
  // derivándolo de `--card-accent`.
  // El tooltip solo se abre con el ratón/foco sobre el icono `Info` (abajo):
  // este estado es el que lo manda, y el icono enseña el cursor de ayuda.
  const [tipOpen, setTipOpen] = useState(false);
  return (
    <div
      className={cn("card-surface group relative overflow-visible p-5", className)}
      /* Como `Card`: sin `backdrop-filter`. Estas tarjetas viven sobre el
         fondo sólido de la app (el desenfoque no tiene nada que desenfocar)
         y siete raíces de composición con blur se notaban al desplazarse. */
      style={{ "--card-accent": "var(--color-brand-500)", "--card-backdrop": "none" }}
    >
      <CardSurface />

      {/* El brillo superior: 1px que se apaga hacia los lados. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-[var(--card-accent)]/40 to-transparent"
      />

      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-[13px] font-medium tracking-wide text-ink-muted">{label}</p>
            {tooltip && (
              <button
                type="button"
                className="grid h-7 w-7 cursor-help place-items-center rounded-full text-slate-400 outline-none transition-colors hover:bg-slate-100 hover:text-brand-600 focus-visible:bg-slate-100 focus-visible:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-brand-400 dark:focus-visible:bg-slate-800"
                aria-label={`${label}: ${tooltip.title}`}
                aria-expanded={tipOpen}
                onMouseEnter={() => setTipOpen(true)}
                onMouseLeave={() => setTipOpen(false)}
                onFocus={() => setTipOpen(true)}
                onBlur={() => setTipOpen(false)}
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className="mt-2 text-[30px] font-bold leading-none tracking-tight text-ink">{value}</p>
          {sublabel && <p className="mt-1.5 text-xs font-medium text-ink-muted">{sublabel}</p>}
        </div>
        {Icon && (
          /* Fondo, texto y borde de marca fijos: son las tres clases de las que
             se leen los indicadores que comprueba qa/accent-probe.js para
             verificar que el acento sigue vivo. Lo que se les añade encima es
             el relieve, que va en `box-shadow`. */
          <div
            className={cn(
              "card-icon relative grid h-11 w-11 shrink-0 place-items-center rounded-xl border backdrop-blur-sm transition-transform duration-300 group-hover:scale-105",
              "bg-brand-50 text-brand-700 border-brand-200/60 dark:bg-brand-950/50 dark:text-brand-300 dark:border-brand-800/50"
            )}
          >
            <Icon className="relative h-5 w-5" strokeWidth={1.9} />
          </div>
        )}
      </div>
      <StatTooltip tooltip={tooltip} open={tipOpen} />
    </div>
  );
}
