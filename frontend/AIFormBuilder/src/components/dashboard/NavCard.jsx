import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { CardDecor } from "./CardDecor.jsx";
import { CardSurface } from "../ui/CardSurface.jsx";
import { cn } from "../../lib/utils.js";
import { accents } from "@/shared/styles/tokens";

/**
 * Tarjeta del bento del panel · diseño «Aperture».
 *
 * La superficie (borde, fondo translúcido, sombras en cuatro capas, mesh, grano
 * y el glow del hover) está definida una sola vez en `src/index.css` con las
 * utilidades `card-surface`, `card-mesh`, `card-grain` y `card-rim`. Aquí solo
 * se dice qué variante es cada tarjeta y se pinta el contenido.
 *
 * `--accent` es el color de la tarjeta y lo heredan todas sus capas; la
 * insignia no lo pone y usa el de la marca, porque `card-surface` lo declara
 * como valor por defecto.
 *
 * Lo que distingue a estas cinco tarjetas (todo en `index.css`, bloque
 * «NavCard · Aperture», colgado de `.dashboard-nav-card`):
 *   · PROFUNDIDAD: la inclinación 3D se acompaña de parallax por capas. El
 *     abanico del fondo se mueve contra el cursor, el icono y el dial a favor:
 *     tres planos que se separan al mover el ratón.
 *   · FOIL: un destello especular (`.nc-foil`) cuya posición va ligada al
 *     cursor, más un foco de luz y una cuadrícula «de plano» bajo el puntero.
 *   · Un haz de luz que recorre el filo de la tarjeta mientras está en hover.
 *   · El icono lleva un satélite en órbita; el dial es magnético: la flecha
 *     gira de ↗ a → y un anillo se dibuja alrededor.
 *   · Marcas de esquina tipo visor y una barra de luz en el borde izquierdo.
 *   · La insignia respira: un barrido de luz la cruza cada pocos segundos.
 * El hover y el foco de teclado producen exactamente el mismo estado.
 *
 * Nada de esto cambia el contrato del componente: mismos props, mismo
 * `onClick`, mismo botón, mismas capas de texto. El seguimiento del cursor
 * escribe variables CSS directamente en el nodo (sin estado ni renders).
 *
 * La raíz lleva además la clase propia `dashboard-nav-card`: la usan las
 * cinco tarjetas del bento del panel (Crear formulario, Plantillas, Todos
 * los formularios, Publicados y Borradores) y las tarjetas de formularios
 * (`FormCard`, las de «Tus formularios» en esta misma página y las de Mis
 * Formularios), que comparten así el sistema Aperture. Todo cuelga de ahí
 * sin tocar la utilidad compartida `card-surface` ni las tarjetas de
 * estadísticas (`StatCard`).
 */
export function NavCard({
  title,
  description,
  icon: Icon,
  onClick,
  hero = false,
  accent = accents.gold,
  decor = "a",
  badge,
  className,
}) {
  const ref = useRef(null);
  // Mismo presupuesto por frame que `FormCard`: `pointermove` llega mucho más
  // seguido que el refresco de pantalla, y medir el rect en cada evento forzaba
  // un recálculo de layout por evento. Se guarda el último punto y un rAF lo
  // vuelca a las variables CSS (sin estado ni renders).
  const pointerFrameRef = useRef(null);
  const pointerPointRef = useRef(null);

  // Posición del cursor y leve inclinación. Solo con ratón: en táctil no hay
  // «hover» real y la inclinación se vería como un salto al tocar.
  const handlePointerMove = (event) => {
    if (event.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    pointerPointRef.current = { el, x: event.clientX, y: event.clientY };
    if (pointerFrameRef.current !== null) return;
    pointerFrameRef.current = requestAnimationFrame(() => {
      pointerFrameRef.current = null;
      const point = pointerPointRef.current;
      if (!point) return;
      const { el: target, x: clientX, y: clientY } = point;
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      target.style.setProperty("--nc-mx", `${x}px`);
      target.style.setProperty("--nc-my", `${y}px`);
      // −1…1 desde el centro: alimenta inclinación y parallax; `--nc-fx` es la
      // posición (en %) del destello especular.
      const px = (x / rect.width - 0.5) * 2;
      const py = (y / rect.height - 0.5) * 2;
      target.style.setProperty("--nc-px", px.toFixed(3));
      target.style.setProperty("--nc-py", py.toFixed(3));
      target.style.setProperty("--nc-ry", `${(px * 4.5).toFixed(2)}deg`);
      target.style.setProperty("--nc-rx", `${(-py * 4.5).toFixed(2)}deg`);
      target.style.setProperty("--nc-fx", `${((x / rect.width) * 100).toFixed(1)}%`);
    });
  };

  // Al salir se borran las variables: el CSS vuelve a sus valores de reposo.
  const handlePointerLeave = () => {
    if (pointerFrameRef.current !== null) {
      cancelAnimationFrame(pointerFrameRef.current);
      pointerFrameRef.current = null;
    }
    pointerPointRef.current = null;
    const el = ref.current;
    if (!el) return;
    ["--nc-mx", "--nc-my", "--nc-rx", "--nc-ry", "--nc-px", "--nc-py", "--nc-fx"].forEach((name) =>
      el.style.removeProperty(name)
    );
  };

  return (
    <button
      ref={ref}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      data-variant={hero ? "hero" : "tile"}
      /* La insignia no pone su color de acento: su degradado es de marca, así
         que el mesh, el filo y el glow salen del cian de la cuenta. Con el oro
         por defecto el resplandor del hover salía dorado sobre una tarjeta
         cian, que es justo la mezcla que no debe existir. El abanico de
         `CardDecor` sí conserva su color propio (`--accent`). */
      style={{
        "--accent": accent,
        "--card-accent": hero ? "var(--color-brand-500)" : accent,
        /* Sin `backdrop-filter`: el bento vive sobre el fondo sólido de la
           app, así que el desenfoque no desenfoca nada visible y solo suma
           una raíz de composición por tarjeta al hacer scroll. Mismo criterio
           que `Card`. El fondo translúcido ya da la lectura de cristal. */
        "--card-backdrop": "none",
      }}
      className={cn(
        "dashboard-nav-card group relative flex aspect-[4/2.95] flex-col overflow-hidden p-7 text-left",
        "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500",
        /* La insignia también pasa por `card-surface`: su `background-color`
           queda tapado por el degradado de `bg-brand-hero`, que va en
           `background-image`, y a cambio gana el mismo borde, las mismas
           cuatro sombras y el mismo hover que las otras cinco. */
        "card-surface",
        hero && "bg-brand-hero text-white",
        className
      )}
    >
      {/* Mesh + grano + filo. En la insignia el mesh lo aporta el propio
          `bg-brand-hero` y el grano sí suma, así que solo van esos dos. */}
      <CardSurface mesh={!hero} />

      {/* Cuadrícula de puntos «de plano»: tenue arriba a la izquierda y
          revelada bajo el cursor mientras hay hover. */}
      <span aria-hidden="true" className="nc-dots" />

      {/* Destello especular (foil): una banda de luz ligada a la posición del
          cursor; en la insignia además cruza sola cada pocos segundos. */}
      <span aria-hidden="true" className="nc-foil" />

      {/* El brillo superior: 1px que se apaga hacia los lados. */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-px",
          hero
            ? "bg-gradient-to-r from-transparent via-white/25 to-transparent"
            : "bg-gradient-to-r from-transparent via-[var(--card-accent)]/45 to-transparent"
        )}
      />

      {/* Marcas de esquina tipo visor y barra de luz del borde izquierdo. */}
      <span aria-hidden="true" className="nc-ticks" />
      <span aria-hidden="true" className="nc-edge" />

      {/* El motivo de la esquina: el mismo abanico de `CardDecor` que llevan las
          tarjetas de formularios. */}
      <div className="nc-layer-decor pointer-events-none absolute bottom-0 right-0 opacity-[0.98] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03] group-hover:rotate-[0.6deg] dark:opacity-[0.94] dark:brightness-[1.08] dark:group-hover:opacity-100 dark:group-hover:brightness-[1.12]">
        <CardDecor variant={hero ? "hero" : decor} color={accent} />
      </div>

      {/* El velo de la insignia: sube el contraste del texto blanco sobre un
          degradado de marca claro sin tocar el color de la tarjeta. */}
      {hero && (
        <div aria-hidden="true" className="card-hero-scrim pointer-events-none absolute inset-0" />
      )}

      {/* Contenedor del icono: relieve de cristal, no un círculo de color plano.
          En la insignia el cristal es claro y el trazo va en tinta profunda.
          Conserva `card-icon`, `card-accent-ink` y el `backgroundColor` en
          línea: son lo que lee el QA de acento (qa/accent-probe.js). El
          movimiento del hover vive en `.dashboard-nav-card .card-icon`. */}
      {Icon && (
        <div
          className={cn(
            "card-icon relative ml-auto grid h-10 w-10 place-items-center rounded-2xl border backdrop-blur-sm",
            hero
              ? "border-white/25 bg-white/16 text-brand-950"
              : "card-icon-frame card-accent-ink"
          )}
          style={!hero ? { backgroundColor: `color-mix(in srgb, ${accent} 11%, transparent)` } : undefined}
        >
          <Icon className="relative h-[22px] w-[22px]" strokeWidth={1.75} />
        </div>
      )}

      {/* Título y descripción. La línea que se alarga bajo el título es el
          `::after` de este `h3` (CSS), no un elemento más. */}
      <div className="relative mt-auto max-w-[76%]">
        <h3
          className={cn(
            "text-[18px] font-bold leading-none tracking-[-0.01em]",
            hero ? "text-white" : "text-ink"
          )}
        >
          {title}
        </h3>
        {description && (
          <p
            className={cn(
              "mt-2 text-[13.5px] leading-[1.50]",
              hero ? "text-white/82 dark:text-white/85" : "text-ink-muted"
            )}
          >
            {description}
          </p>
        )}
      </div>

      {/* Pie: dial + píldora */}
      <div className="relative mt-5 flex items-center gap-3">
        <span
          className={cn(
            "nc-dial-btn relative grid h-9 w-9 place-items-center rounded-full border text-[13px]",
            hero
              ? "card-arrow border-white bg-white text-brand-700 group-hover:scale-105 dark:bg-white dark:text-brand-800"
              /* `card-arrow` / `card-arrow-on` llevan relleno, glifo y relieve
                 como un solo par de utilidades, y `--card-accent` ya viene
                 puesto en la raíz de la tarjeta. El glifo oscuro conserva
                 contraste en todos los acentos del panel. */
              : "card-arrow group-hover:card-arrow-on group-hover:scale-105"
          )}
        >
          {/* Anillo que se dibuja alrededor del botón al hover/foco. */}
          <svg className="nc-dial" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
            <circle cx="20" cy="20" r="18.5" pathLength="1" />
          </svg>
          <ArrowRight className="nc-arrow-glyph h-4 w-4" />
        </span>
        {badge != null &&
          (hero ? (
            /* En la insignia la píldora es de cristal blanco: el acento de la
               tarjeta es el de la marca y aquí competiría con el degradado. */
            <span className="inline-flex items-center rounded-full border border-white/20 bg-white/15 px-2.5 py-1 text-xs font-semibold leading-none tracking-wide text-white backdrop-blur dark:border-white/25 dark:bg-white/18">
              {badge}
            </span>
          ) : (
            <span className="card-pill">{badge}</span>
          ))}
      </div>
    </button>
  );
}
