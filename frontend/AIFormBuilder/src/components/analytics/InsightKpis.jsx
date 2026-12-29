import { TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { insightKpiTint } from "../../lib/kpiTint.js";

/**
 * Tiles de KPI del bento de estadísticas (super_admin y entity_admin).
 * Extraído de `pages/Insights.jsx` para que AMBAS páginas de estadísticas
 * pinten exactamente los mismos KPIs con la misma alineación de texto:
 * una sola definición, sin duplicar el markup.
 *
 * Diseño «Cristal con sombra de color» (estilos en index.css):
 *   · El card (`.kpi`) es cristal NEUTRO: `--surface` al 60 % sin mezclar el
 *     color del rol dentro del fondo, blur 28 px, saturate 1.3, borde claro y
 *     brillo fino superior.
 *   · El color del rol vive SOLO en la sombra translúcida debajo de cada card
 *     (`.kpi-shell::before`, detrás del cristal): el `backdrop-filter` la
 *     difumina y el cristal recoge de ella un velo leve de color.
 *   · Color de la sombra (`--kpi-tint` vía `insightKpiTint`):
 *       - super_admin: el acento guardado en Configuración/Apariencia, que
 *         `PreferencesSync` aplica en vivo sobre `--color-brand-500`.
 *       - entity_admin: el azul primordial de la casa (`MANAGED_ACCENT`,
 *         #001adb), independientemente del acento de otro usuario.
 *   · Sin placa de fondo detrás del grupo (`.kpi-grid` no pinta `::before`).
 *   · La píldora de variación conserva su color semántico (verde/rojo).
 */
export function InsightKpiGrid({ kpis = [] }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const tint = insightKpiTint(user);
  return (
    <div
      className="kpi-grid grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-5"
      style={{ "--kpi-tint": tint }}
    >
      {kpis.map((k) => (
        <div key={k.label} className="kpi-shell">
          <article className="kpi">
            <span className="kpi-icon" aria-hidden="true">
              <k.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </span>
            <p className="kpi-label">{k.label}</p>
            <p className="kpi-value font-mono">{k.value}</p>
            {k.delta != null ? (
              <p className={cn("kpi-pill", k.delta >= 0 ? "is-up" : "is-down")}>
                {k.delta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                {Math.abs(k.delta)}% <span className="kpi-pill-note">{t("thisWeek")}</span>
              </p>
            ) : (
              <p className="kpi-sub">{k.sub}</p>
            )}
          </article>
        </div>
      ))}
    </div>
  );
}
