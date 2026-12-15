import { cn } from "../../lib/utils.js";

/**
 * Premium chart card — light: airy white, dark: ink glass with neon orbs.
 * Perfect contrast.
 *
 * Rendimiento (página de estadísticas): el fondo es OPACO en ambos temas
 * (`bg-white` / `dark:bg-slate-900`), así que el `backdrop-blur-xl` que
 * llevaba no difuminaba nada visible y solo obligaba al navegador a
 * recalcular el desenfoque de cada tarjeta en cada frame de scroll —
 * con una docena de ChartCards en la página era la primera causa de los
 * tirones. Fuera también el `blur-2xl` de las órbitas ambientales
 * (filter rasterizado por tarjeta): el mismo halo suave se pinta ahora
 * con un degradado radial, sin filtro. Y `transition-all` pasa a las
 * tres propiedades que de verdad anima el hover.
 */
export function ChartCard({ title, subtitle, icon: Icon, right, className, bodyClass, children }) {
  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[22px] border border-slate-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_18px_42px_-20px_rgba(16,24,40,0.14)] transition-[transform,box-shadow,border-color] duration-300",
        "hover:-translate-y-0.5 hover:shadow-[0_8px_28px_-14px_rgba(16,24,40,0.16),0_22px_48px_-20px_rgba(16,24,40,0.16)] hover:border-slate-200",
        "dark:border-slate-800 dark:bg-slate-900 dark:shadow-[0_16px_48px_rgba(0,0,0,0.45),0_4px_16px_rgba(0,0,0,0.35)] dark:hover:border-slate-700 dark:hover:shadow-[0_20px_56px_rgba(0,0,0,0.55)]",
        className
      )}
    >
      {/* top hairline — light: slate, dark: white 7% for glass edge */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-slate-900/[0.06] to-transparent dark:via-white/[0.07]" />
      {/* inner ring — subtle depth */}
      <div className="pointer-events-none absolute inset-0 rounded-[22px] ring-1 ring-black/[0.02] dark:ring-white/[0.06]" />
      {/* glass highlight — white wash light, subtle sheen dark */}
      <div className="pointer-events-none absolute inset-0 rounded-[22px] bg-gradient-to-b from-white to-transparent opacity-60 dark:from-white/[0.05] dark:to-transparent dark:opacity-100" />
      {/* ambient orbs — halo radial sin filtro (antes: blur-2xl por tarjeta) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full opacity-60 transition-opacity duration-500 group-hover:opacity-80 dark:opacity-90 dark:group-hover:opacity-100"
        style={{ background: "radial-gradient(closest-side, color-mix(in srgb, var(--color-brand-500) 14%, transparent), transparent)" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -right-16 h-32 w-32 rounded-full bg-amber-500/10 opacity-60 transition-opacity duration-500 [mask-image:radial-gradient(closest-side,black,transparent)] dark:bg-amber-400/15 dark:opacity-90 dark:group-hover:opacity-100"
      />
      {/* dark depth vignette */}
      <div className="pointer-events-none absolute inset-0 rounded-[22px] bg-gradient-to-t from-black/0 via-transparent to-transparent dark:from-black/[0.12] dark:via-transparent hidden dark:block" />

      <div className="relative z-10 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-3">
          {Icon && (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-brand-200/60 bg-brand-50 text-brand-700 shadow-sm transition-transform duration-300 group-hover:scale-105 dark:border-brand-800/50 dark:bg-brand-950/50 dark:text-brand-300 dark:shadow-[var(--shadow-brand-glow)]">
              <Icon className="h-5 w-5" strokeWidth={1.85} />
            </span>
          )}
          <div>
            <h3 className="text-[13.5px] font-bold tracking-tight text-slate-900 dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs font-medium leading-tight text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
        </div>
        {right && <div className="flex items-center">{right}</div>}
      </div>

      <div className={cn("relative z-10 mt-5 flex-1", bodyClass)}>{children}</div>
    </div>
  );
}
