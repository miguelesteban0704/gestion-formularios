import { useMemo } from "react";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useTheme } from "../../hooks/useTheme.js";
import { PRISM_PALS } from "./PrismPalette.js";
import { FluidTube } from "./FluidTube.jsx";
import { cursorPointerProps } from "./cursorVars.js";
import "./PrismBars.css";

/* ────────────────────────────────────────────────────────────────────────
   PrismBars — desglose por respuesta con EL MISMO diseño que el chart de
   conversión/finalización (Funnel): cápsula de cristal con chip de color,
   tubo de doble pared con fluido vivo (FluidTube) y píldora de % del color
   de la fila. La fila fija --fl/--fb/--fd desde PrismPalette y comparte
   las clases `.fn-*` de PrismBars.css con el embudo: un solo diseño.
   · La barra mide EXACTAMENTE el % mostrado (sin mínimo visual).
   · Sin Framer ni estado de hover por fila (decenas de filas en la
     página): el tilt/destello siguen las variables del cursor en CSS.
   Datos: [{ label, value, pal?, muted? }] — % sobre el total de la serie.
   ──────────────────────────────────────────────────────────────────────── */
const MUTED_PAL = PRISM_PALS[PRISM_PALS.length - 1]; /* pizarra: «Sin responder» */

export function PrismBars({ data = [], palette = PRISM_PALS, className }) {
  const { t } = useLanguage();
  const { isDark } = useTheme();

  const rows = useMemo(
    () =>
      (data || [])
        .map((d, i) => ({
          label: d.label,
          value: Number(d.value) || 0,
          pal: d.pal || (d.muted ? MUTED_PAL : palette[i % palette.length] || palette[0]),
        }))
        .filter((d) => d.value > 0),
    [data, palette],
  );

  const total = useMemo(() => rows.reduce((s, d) => s + d.value, 0), [rows]);

  if (!rows.length) {
    return <p className={cn("pb-empty fn-list", isDark ? "pb-dark fn-dark" : "pb-light fn-light")}>{t("noDataYet")}</p>;
  }

  return (
    <div className={cn("pb-list fn-list qb-list", isDark ? "pb-dark fn-dark" : "pb-light fn-light", className)}>
      {rows.map((d, i) => {
        const pct = total ? (d.value / total) * 100 : 0;
        return (
          <div
            key={d.label}
            className="pb-row fn-row"
            style={{ "--fl": d.pal.light, "--fb": d.pal.base, "--fd": d.pal.deep }}
            {...cursorPointerProps}
          >
            <span className="fn-icon qb-chip" aria-hidden="true">
              <span
                className="qb-chip-dot"
                style={{
                  background: `linear-gradient(135deg, ${d.pal.light}, ${d.pal.base})`,
                  boxShadow: `0 0 10px ${d.pal.base}99`,
                }}
              />
            </span>
            <span className="pb-name" title={d.label}>
              {d.label}
            </span>
            <FluidTube pct={pct} index={i} />
            <span className="pb-count">{d.value.toLocaleString()}</span>
            <span className="pb-pill fn-pill">{Math.round(pct)}%</span>
          </div>
        );
      })}
    </div>
  );
}
