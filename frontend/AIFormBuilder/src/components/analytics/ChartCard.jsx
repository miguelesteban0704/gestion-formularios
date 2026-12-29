import { cn } from "../../lib/utils.js";

/**
 * Tarjeta contenedora de gráficos.
 *
 * Dos variantes:
 * - `glass={false}` (por defecto, usada en Analytics, Funnel y QuestionChart):
 *   superficie opaca (`bg-white` / `dark:bg-slate-900`), sin desenfoque de
 *   fondo por tarjeta para que el scroll siga siendo fluido.
 * - `glass` (las tarjetas de Insights y EntityStats): mismo cristal neutro
 *   que `InsightKpiGrid` (`.kpi-glass-card` dentro de `.kpi-glass-shell`):
 *   fondo `--surface` sin color del rol, y ese color como sombra translúcida
 *   suave debajo de la tarjeta (`--kpi-tint`, heredado de la página: acento
 *   guardado para super_admin, azul primordial para entity_admin).
 *   `className` y `style` van en la envoltura externa para que márgenes
 *   (`mt-5`) y colocación en la rejilla queden fuera del cristal.
 */
export function ChartCard({ title, subtitle, icon: Icon, right, className, bodyClass, glass = false, style, children }) {
  if (glass) {
    return (
      <div className={cn("kpi-glass-shell", className)} style={style}>
        <section className="kpi-glass-card group flex flex-1 flex-col p-6">
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <div className="flex items-center gap-3">
              {Icon && (
                <span className="kpi-icon shrink-0" aria-hidden="true">
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </span>
              )}
              <div>
                <h3 className="kpi-glass-title text-[13.5px] font-bold tracking-tight">{title}</h3>
                {subtitle && (
                  <p className="kpi-glass-subtitle mt-0.5 text-xs font-medium leading-tight">{subtitle}</p>
                )}
              </div>
            </div>
            {right && <div className="flex items-center">{right}</div>}
          </div>

          <div className={cn("relative z-10 mt-5 flex-1", bodyClass)}>{children}</div>
        </section>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[22px] border border-slate-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_18px_42px_-20px_rgba(16,24,40,0.14)] transition-[transform,box-shadow,border-color] duration-300",
        "hover:-translate-y-0.5 hover:shadow-[0_8px_28px_-14px_rgba(16,24,40,0.16),0_22px_48px_-20px_rgba(16,24,40,0.16)] hover:border-slate-200",
        "dark:border-slate-800 dark:bg-slate-900 dark:shadow-[0_16px_48px_rgba(0,0,0,0.45),0_4px_16px_rgba(0,0,0,0.35)] dark:hover:border-slate-700 dark:hover:shadow-[0_20px_56px_rgba(0,0,0,0.55)]",
        className
      )}
      style={style}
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
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-brand-200/60 bg-brand-50 text-brand-700 shadow-sm transition-transform duration-300 group-hover:scale-105 dark:border-brand-800/50 dark:bg-brand-950/50 dark:text-white dark:shadow-[var(--shadow-brand-glow)]">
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
