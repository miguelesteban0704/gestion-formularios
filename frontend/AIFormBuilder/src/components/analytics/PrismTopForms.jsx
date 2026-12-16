import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { cn, parseDateOnly } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useTheme } from "../../hooks/useTheme.js";
import { analyticsPath } from "../../lib/routes.js";
import { hLabel } from "./PrismHeatmap.jsx";
import { FluidTube } from "./FluidTube.jsx";
import { cursorPointerProps } from "./cursorVars.js";
import "./PrismTopForms.css";

/* ────────────────────────────────────────────────────────────────────────
   PrismTopForms — "Formularios destacados" con EL MISMO diseño que el
   chart de conversión/finalización (Funnel) y que el desglose de
   preguntas: cápsula de cristal `.fn-row`, tubo de doble pared con
   fluido vivo (FluidTube) y píldora del % legible en claro y oscuro
   (`.fn-list.pb-light/.pb-dark .fn-pill` de PrismBars.css). La fila
   fija --fl/--fb/--fd desde su paleta por formulario.
   · La barra mide EXACTAMENTE el % mostrado (conversión); si supera
     100%, el tubo lo recorta a su ancho y la píldora enseña el % real.
   · El chip de la izquierda lleva el número de ranking (donde el
     desglose lleva el punto de color de la opción).
   · Tooltip de vidrio con mini-histograma REAL por formulario de sus
     últimos días CON respuestas (día de la semana, fecha con día y
     mes y hora pico) — sin cambios.
   Datos: [{ id, title, responses, views, conversion,
   history:[{date,count,peakHour}] }].
   ──────────────────────────────────────────────────────────────────────── */

/* Color primordial: #001EFE (azul brillante). light es una parada clara
   para fondos/brillos y deep una parada oscura para profundidad/sombras. */
const PRIMORDIAL = "#001EFE";
const PRIMORDIAL_LIGHT = "#6b9cff";
const PRIMORDIAL_DEEP = "#0015c2";

/* Paleta de referencia por nombre conocido — todas las filas usan ahora el
   mismo color primordial, sin distinción por título del formulario. */
const REF_COLORS = [
  { test: /newsletter/i, light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { test: /restaurant/i, light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { test: /feedback/i, light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { test: /research/i, light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { test: /satisfaction/i, light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { test: /conf|registr/i, light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
];
const FALLBACKS = [
  { light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
  { light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP },
];
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const colorFor = (title, i) => {
  for (const c of REF_COLORS) {
    if (c.test.test(String(title || ""))) {
      const { test: _t, ...pal } = c;
      return pal;
    }
  }
  return FALLBACKS[i % FALLBACKS.length] || FALLBACKS[0];
};

const dayKeyOf = (date) => {
  try {
    return DAY_KEYS[parseDateOnly(date).getDay()] || "sun";
  } catch {
    return "sun";
  }
};

/* Día + mes abreviado localizados («8 dic» / «Dec 8») para el tooltip:
   el kicker solo nombraba el día de la semana («LUNES») y el eje del
   mini-histograma solo sus dos primeras letras, así que no se sabía de
   qué mes eran esos días. Sin fecha válida devuelve "" y el tooltip
   conserva su texto anterior. */
const dayMonthLabel = (date, language) => {
  try {
    const d = parseDateOnly(date);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat(language === "es" ? "es" : "en", {
      day: "numeric",
      month: "short",
    }).format(d);
  } catch {
    return "";
  }
};

export default function PrismTopForms({ data = [], total = 0, className, guestMode = false, onSelect = null }) {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { isDark } = useTheme();
  const [hover, setHover] = useState(null);
  const rootRef = useRef(null);
  const tipRef = useRef(null);
  const coordsRef = useRef({ x: 0, y: 0 });
  const hoverRef = useRef(null);
  const tipFrameRef = useRef(0);

  const rows = useMemo(() => {
    const tot = Number(total) || 0;
    return (data || []).map((f, i) => {
      const pal = colorFor(f.title, i);
      const hist = Array.isArray(f.history) ? f.history : [];
      let peakIdx = -1;
      let peakCount = 0;
      hist.forEach((h, hi) => {
        const c = Number(h?.count) || 0;
        if (c > peakCount) {
          peakCount = c;
          peakIdx = hi;
        }
      });
      const peak = peakIdx >= 0 ? hist[peakIdx] : null;
      /* Mes del pico y rango de fechas del histograma (primer–último día):
         si la semana cruza de mes, el rango nombra los dos («28 nov – 4 dic»). */
      const firstHistLabel = hist.length ? dayMonthLabel(hist[0]?.date, language) : "";
      const lastHistLabel = hist.length ? dayMonthLabel(hist[hist.length - 1]?.date, language) : "";
      return {
        ...f,
        pal,
        hist,
        peakIdx,
        peakCount,
        dayName: peak ? t(dayKeyOf(peak.date)) : "",
        peakDateLabel: peak ? dayMonthLabel(peak.date, language) : "",
        histRange:
          firstHistLabel && lastHistLabel && firstHistLabel !== lastHistLabel
            ? `${firstHistLabel} – ${lastHistLabel}`
            : firstHistLabel || lastHistLabel,
        peakHour: peak ? peak.peakHour : null,
        maxHist: Math.max(0, ...hist.map((h) => Number(h?.count) || 0)),
        share: tot ? ((Number(f.responses) || 0) / tot) * 100 : 0,
      };
    });
  }, [data, total, t, language]);

  /* Tooltip: posición guiada y acotada al contenedor (try/catch + clamp). */
  const positionTip = useCallback((cx, cy) => {
    const tip = tipRef.current;
    const root = rootRef.current;
    if (!tip || !root) return;
    try {
      const rb = root.getBoundingClientRect();
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;
      const gap = 14;
      let left = cx - rb.left + gap;
      if (left + tw > rb.width - 10) left = cx - rb.left - tw - gap;
      let top = cy - rb.top - 12;
      if (top + th > rb.height - 8) top = cy - rb.top - th - 8;
      tip.style.left = `${Math.max(8, left)}px`;
      tip.style.top = `${Math.max(4, top)}px`;
    } catch {
      /* sin op */
    }
  }, []);

  /* El tooltip se reposiciona como mucho una vez por frame: `positionTip`
     lee rects del DOM y llamarlo en cada `mousemove` forzaba layout a cada
     evento durante el barrido del ratón sobre las filas. */
  const schedulePosition = useCallback(
    (x, y) => {
      coordsRef.current = { x, y };
      if (tipFrameRef.current) return;
      tipFrameRef.current = window.requestAnimationFrame(() => {
        tipFrameRef.current = 0;
        positionTip(coordsRef.current.x, coordsRef.current.y);
      });
    },
    [positionTip],
  );

  const handleMove = useCallback(
    (e, i) => {
      setHover((h) => (h === i ? h : i));
      schedulePosition(e.clientX, e.clientY);
    },
    [schedulePosition],
  );

  const hide = useCallback(() => {
    setHover(null);
    if (tipFrameRef.current) {
      window.cancelAnimationFrame(tipFrameRef.current);
      tipFrameRef.current = 0;
    }
    if (tipRef.current) tipRef.current.style.opacity = "0";
  }, []);

  useEffect(() => {
    hoverRef.current = hover;
  }, [hover]);

  useEffect(
    () => () => {
      if (tipFrameRef.current) window.cancelAnimationFrame(tipFrameRef.current);
    },
    [],
  );

  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip) return;
    tip.style.opacity = hover != null ? "1" : "0";
    if (hover != null) positionTip(coordsRef.current.x, coordsRef.current.y);
  }, [hover, positionTip, rows]);

  /* Re-posiciona si el panel cambia de tamaño. Se suscribe una sola vez
     (lee el hover desde el ref): antes dependía de `hover` y recreaba el
     ResizeObserver en cada entrada/salida de fila. */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (hoverRef.current != null) positionTip(coordsRef.current.x, coordsRef.current.y);
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [positionTip]);

  const active = hover != null ? rows[hover] : null;
  const activeHasHist = !!active && active.hist.length > 0;
  const activePeak = !!active && active.peakCount > 0;
  const tipKicker = active
    ? activePeak
      ? `${active.dayName.toUpperCase()}${active.peakDateLabel ? ` ${active.peakDateLabel.toUpperCase()}` : ""}${active.peakHour != null ? ` · ${hLabel(active.peakHour).toUpperCase()}` : ""} · ${t("peakDay").toUpperCase()}`
      : String(active.title || "").toUpperCase()
    : "";

  /* Si el formulario tiene menos de 7 días con respuestas, barras y
     etiquetas ocupan solo sus huecos (1/7 por día), centrados: sin esto,
     1-2 barras se estirarían a todo el ancho del tooltip. */
  const miniSlotsStyle =
    active && active.hist.length > 0 && active.hist.length < 7
      ? { width: `${(active.hist.length / 7) * 100}%`, marginInline: "auto" }
      : undefined;

  return (
    <div
      ref={rootRef}
      className={cn(
        "pt-root fn-list qb-list",
        isDark ? "pt-dark pb-dark fn-dark" : "pt-light pb-light fn-light",
        className,
      )}
      onMouseLeave={hide}
    >
      {rows.length === 0 && (
        <p className="pt-empty">{t("noDataYet")}</p>
      )}

      {rows.map((f, i) => {
        const on = hover === i;
        /* La barra mide EXACTAMENTE el % mostrado a la derecha (conversión):
           línea y número concuerdan. Si la conversión real > 100%, el tubo
           (FluidTube) lo recorta a su ancho máximo — la píldora sigue
           mostrando el % real. El halo de la fila al hover lo pinta el CSS
           del embudo desde --fb (sin estilos inline por fila). */
        const barPct = Math.max(0, Number(f.conversion) || 0);
        return (
          <button
            key={f.id}
            type="button"
            className={cn("pb-row fn-row pt-row", on && "pt-row--on")}
            style={{ "--fl": f.pal.light, "--fb": f.pal.base, "--fd": f.pal.deep }}
            {...cursorPointerProps}
            aria-label={`${i + 1} — ${f.title}, ${f.responses} ${t("responses").toLowerCase()}, ${f.conversion}% ${t("conversion").toLowerCase()}`}
            onMouseEnter={(e) => handleMove(e, i)}
            onMouseMove={(e) => handleMove(e, i)}
            onMouseLeave={hide}
            onFocus={() => setHover(i)}
            onBlur={hide}
            onClick={() => {
              /* `onSelect` lo pone el panel de entidad: sus filas abren la
                 analítica scopeada a su slug. Sin él, el comportamiento de
                 siempre (escaparate o panel global). */
              if (onSelect) {
                onSelect(f);
                return;
              }
              /* Escaparate: la fila abre las estadísticas PÚBLICAS del
                 formulario (`/estadisticas/<slug>`), sin sesión. Apuntar al
                 panel mandaría al invitado al IDP. */
              if (guestMode) {
                if (f.slug) navigate(`/estadisticas/${f.slug}`);
                return;
              }
              navigate(analyticsPath(language, String(f.id)));
            }}
          >
            <span className="fn-icon pt-rank" aria-hidden="true">
              {i + 1}
            </span>
            <span className="pb-name" title={f.title}>
              {f.title}
            </span>
            <FluidTube pct={barPct} index={i} />
            <span className="pb-count">{Number(f.responses).toLocaleString()}</span>
            <span className="pb-pill fn-pill">{f.conversion}%</span>
          </button>
        );
      })}

      {/* Tooltip de vidrio — solo se muestra en hover */}
      <div ref={tipRef} className="pt-tip" role="status" style={{ opacity: 0 }}>
        {active && (
          <>
            <div className="pt-tip-kicker">
              <i
                style={{
                  background: `linear-gradient(135deg, ${active.pal.light}, ${active.pal.base})`,
                  boxShadow: `0 0 8px ${active.pal.base}`,
                }}
              />
              {tipKicker}
            </div>
            <div className="pt-tip-val">{activePeak ? active.peakCount.toLocaleString() : (Number(active.responses) || 0).toLocaleString()}</div>
            <div className="pt-tip-lab">{t("responses")}</div>

            {activeHasHist && (
              <div className="pt-mini" aria-hidden="true">
                <div className="pt-mini-bars" style={miniSlotsStyle}>
                  {active.hist.map((h, hi) => {
                    const c = Number(h?.count) || 0;
                    const hgt = active.maxHist ? Math.max(3, (c / active.maxHist) * 30) : 3;
                    const isPeak = hi === active.peakIdx && activePeak;
                    return (
                      <span
                        key={h?.date || hi}
                        className={cn("pt-mini-bar", isPeak && "pt-mini-bar--peak", !isPeak && c === 0 && "pt-mini-bar--zero")}
                        style={{
                          height: `${hgt}px`,
                          ...(isPeak
                            ? { background: `linear-gradient(180deg, ${PRIMORDIAL_LIGHT}, ${PRIMORDIAL})`, boxShadow: `0 0 10px ${PRIMORDIAL}` }
                            : { background: `linear-gradient(180deg, ${active.pal.light}, ${active.pal.base})` }),
                        }}
                        title={`${h?.date ? dayMonthLabel(h.date, language) || h.date : ""}: ${c}`}
                      />
                    );
                  })}
                </div>
                <div className="pt-mini-labs" style={miniSlotsStyle}>
                  {active.hist.map((h, hi) => (
                    <span key={h?.date || hi}>{h?.date ? t(dayKeyOf(h.date)).slice(0, 2) : ""}</span>
                  ))}
                </div>
                {active.histRange && <div className="pt-mini-range">{active.histRange}</div>}
              </div>
            )}

            <div className="pt-tip-foot">
              <span style={{ color: active.pal.light }}>{active.share.toFixed(1)}% {t("ofTotal")}</span>
              <span>· {active.conversion}% {t("conversion").toLowerCase()}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}