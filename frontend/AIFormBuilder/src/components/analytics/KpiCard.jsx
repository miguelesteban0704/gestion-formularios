import { useEffect, useId, useRef, useState } from "react";
import { cn } from "../../lib/utils.js";
import { Tooltip } from "../ui/Tooltip.jsx";
import PrismBar from "./PrismBar.jsx";

// `brand` es la única entrada que sigue a la marca; el resto son acentos
// fijos para distinguir series de datos y no deben cambiar con el tema.
const ACCENTS = {
  brand: { chip: "border-brand-200/60 bg-brand-50 text-brand-700 dark:border-brand-800/50 dark:bg-brand-950/50 dark:text-white dark:shadow-[var(--shadow-brand-glow)]", bar: "from-brand-400 to-brand-600", barGlow: "shadow-[var(--shadow-brand-glow)]", orb: "var(--color-brand-500)" },
  gold: { chip: "border-amber-200/60 bg-amber-50 text-amber-700 dark:border-amber-800/40 dark:bg-amber-950/30 dark:text-white dark:shadow-[0_0_20px_rgba(245,158,11,0.12)]", bar: "from-amber-400 to-amber-600", barGlow: "shadow-[0_0_10px_rgba(212,164,58,0.25)]", orb: "#f59e0b" },
  slate: { chip: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white", bar: "from-slate-400 to-slate-600", barGlow: "shadow-[0_0_10px_rgba(100,116,139,0.25)]", orb: "#64748b" },
  green: { chip: "border-emerald-200/60 bg-emerald-50 text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-950/30 dark:text-white dark:shadow-[0_0_20px_rgba(16,185,129,0.12)]", bar: "from-emerald-400 to-teal-600", barGlow: "shadow-[0_0_10px_rgba(5,150,105,0.25)]", orb: "#10b981" },
  amber: { chip: "border-amber-200/60 bg-amber-50 text-amber-700 dark:border-amber-800/30 dark:bg-amber-950/30 dark:text-white", bar: "from-amber-400 to-amber-600", barGlow: "shadow-[0_0_10px_rgba(212,164,58,0.25)]", orb: "#f59e0b" },
  pink: { chip: "border-pink-200/60 bg-pink-50 text-pink-600 dark:border-pink-800/30 dark:bg-pink-950/30 dark:text-white", bar: "from-pink-400 to-pink-600", barGlow: "shadow-[0_0_10px_rgba(219,39,119,0.25)]", orb: "#ec4899" },
  violet: { chip: "border-violet-200/60 bg-violet-50 text-violet-700 dark:border-violet-800/30 dark:bg-violet-950/30 dark:text-white", bar: "from-violet-400 to-violet-600", barGlow: "shadow-[0_0_10px_rgba(124,108,192,0.25)]", orb: "#8b5cf6" },
};

const SPARK_H = 64;
const SPARK_PAD = 8;

/* Curva cúbica monótona: suave, pero sin inventar picos ni bajar de los datos. */
function smoothPath(pts) {
  const slope = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
  const tan = pts.map((_, i) => {
    const a = slope[i - 1] ?? slope[i];
    const b = slope[i] ?? a;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return pts.slice(1).reduce((d, [x, y], i) => {
    const [px, py] = pts[i];
    const h = (x - px) / 3;
    return `${d} C${px + h},${py + tan[i] * h} ${x - h},${y - tan[i + 1] * h} ${x},${y}`;
  }, `M${pts[0][0]},${pts[0][1]}`);
}

/**
 * Mini-gráfico en SVG propio (sin Recharts): curva con degradado y halo, área
 * que se desvanece, punto «en vivo» en el último dato y lectura al pasar el
 * cursor o tocar. Los puntos son HTML para que el SVG estirado no los deforme.
 */
function Sparkline({ data, color }) {
  const id = useId().replace(/:/g, "");
  const plot = useRef(null);
  const [active, setActive] = useState(null);

  /* Entrada: la serie se revela de izquierda a derecha. */
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const anim = plot.current?.animate?.(
      [{ clipPath: "inset(-20px 100% -20px -20px)" }, { clipPath: "inset(-20px -20px -20px -20px)" }],
      { duration: 1100, easing: "cubic-bezier(.22,1,.36,1)" }
    );
    return () => anim?.cancel();
  }, []);

  const counts = data.map((d) => Number(d.count) || 0);
  const max = Math.max(...counts, 1);
  const last = counts.length - 1;
  const pts = counts.map((c, i) => [(i / last) * 100, SPARK_H - SPARK_PAD - (c / max) * (SPARK_H - SPARK_PAD * 2)]);
  const line = smoothPath(pts);

  const i = active != null && active <= last ? active : last;
  const [x, y] = pts[i];
  const hovering = active != null;
  const when = data[i].date ?? data[i].label ?? data[i].day;

  const track = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setActive(Math.round(ratio * last));
  };

  return (
    <div
      className="relative z-10 mt-4 mr-1.5 h-16 touch-pan-y"
      onPointerMove={track}
      onPointerDown={track}
      onPointerLeave={() => setActive(null)}
      aria-hidden="true"
    >
      <div ref={plot} className="h-full w-full">
        <svg viewBox={`0 0 100 ${SPARK_H}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: color, stopOpacity: 0.34 }} />
              <stop offset="0.55" style={{ stopColor: color, stopOpacity: 0.1 }} />
              <stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} />
            </linearGradient>
            <linearGradient id={`line-${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
              <stop offset="0" style={{ stopColor: color, stopOpacity: 0.35 }} />
              <stop offset="0.6" style={{ stopColor: color }} />
              <stop offset="1" style={{ stopColor: `color-mix(in oklab, ${color} 65%, #22d3ee)` }} />
            </linearGradient>
          </defs>
          {/* Línea base punteada */}
          <path d={`M0,${SPARK_H - SPARK_PAD} H100`} stroke="currentColor" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" className="text-slate-300/70 dark:text-slate-600/60" />
          <path d={`${line} L100,${SPARK_H} L0,${SPARK_H} Z`} fill={`url(#area-${id})`} />
          {/* Halo ancho + trazo nítido */}
          {[[8, 0.14], [2.5, 1]].map(([width, opacity]) => (
            <path key={width} d={line} fill="none" stroke={`url(#line-${id})`} strokeWidth={width} opacity={opacity} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>

      {hovering && (
        <span className="pointer-events-none absolute inset-y-0 w-px" style={{ left: `${x}%`, background: `linear-gradient(transparent, ${color}, transparent)` }} />
      )}

      <span className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${(y / SPARK_H) * 100}%` }}>
        {!hovering && <span className="absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden" style={{ background: color }} />}
        <span className="absolute inset-0 rounded-full border-2 border-white dark:border-slate-900" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
      </span>

      {hovering && (
        <span
          className="pointer-events-none absolute bottom-full z-20 mb-1 flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/10 bg-slate-900/90 px-2.5 py-1 text-xs text-white shadow-xl backdrop-blur-md"
          style={{ left: `${x}%`, transform: `translateX(-${x}%)` }}
        >
          <strong className="font-bold tabular-nums">{counts[i].toLocaleString()}</strong>
          {when != null && <span className="text-slate-300">{String(when)}</span>}
        </span>
      )}
    </div>
  );
}

/**
 * Premium KPI tile — light airy, dark ink neon with perfect contrast.
 */
export function KpiCard({ icon: Icon, label, value, sub, accent = "brand", spark, progress, tooltip }) {
  const a = ACCENTS[accent] || ACCENTS.brand;
  const sparkData = spark?.length > 1 ? spark : null;

  return (
    <div className="kpi-shell">
      <div
        // Cristal + sombra coloreada debajo (mismo diseño que InsightKpiGrid/
        // ChartCard glass): la superficie es `.kpi` (fondo `--surface` al 60 %
        // translúcido, blur 28 px, borde claro, brillo superior) y la sombra
        // coloreada vive en `.kpi-shell::before`, detrás del cristal. El
        // tooltip sigue saliendo por portal, por eso el shell es `overflow-visible`.
        className={cn(
          "kpi group relative overflow-visible transition-[transform,border-color] duration-300",
          "hover:-translate-y-0.5 hover:border-slate-200 dark:hover:border-slate-700"
        )}
      >
      {/* Capa decorativa recortada al radio de la tarjeta. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-slate-900/[0.06] to-transparent dark:via-white/[0.07]" />
        <div className="absolute -right-14 -bottom-14 h-32 w-32 rounded-full opacity-[0.14] transition-opacity group-hover:opacity-[0.24] dark:opacity-[0.28] dark:group-hover:opacity-[0.45]" style={{ background: `radial-gradient(closest-side, ${a.orb}, transparent)` }} />
      </div>

      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{label}</p>
            {tooltip && (
              <Tooltip
                side="top"
                align="center"
                maxWidth={300}
                className="shrink-0"
                content={
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider opacity-60">
                      {tooltip.title}
                    </p>
                    {tooltip.description && (
                      <p className="text-xs leading-snug opacity-90">{tooltip.description}</p>
                    )}
                    {tooltip.items?.length > 0 && (
                      <div className="space-y-1 border-t border-slate-200/70 pt-1.5 text-xs leading-snug dark:border-slate-600/50">
                        {tooltip.items.map((item) => (
                          <div key={item.label} className="flex gap-2">
                            <span className="min-w-0 break-words opacity-90">{item.label}</span>
                            <strong className="shrink-0 font-bold tabular-nums">{item.value}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                }
              >
                <span
                  className="grid h-5 w-5 cursor-help place-items-center rounded-full text-slate-400 transition-colors hover:text-brand-600 focus-visible:text-brand-600 dark:text-slate-500 dark:hover:text-brand-400"
                  aria-label={`${label}: ${tooltip.title}`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
                  </svg>
                </span>
              </Tooltip>
            )}
          </div>
          <p className="mt-2 text-[28px] font-black leading-none tracking-tight text-slate-900 dark:text-white [font-family:'Space_Grotesk',ui-monospace,monospace] dark:[text-shadow:0_0_24px_rgba(103,232,249,0.28)]">
            {value}
          </p>
          {sub && <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">{sub}</p>}
        </div>
        {Icon && (
          <div className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl border shadow-sm transition-transform duration-300 group-hover:scale-105", a.chip)}>
            <Icon className="h-5 w-5" strokeWidth={1.9} />
          </div>
        )}
      </div>

      {progress != null && (
        <div className="relative z-10 mt-5 w-full self-stretch">
          <PrismBar value={progress} accent={accent} height={14} label={label} />
        </div>
      )}

      {sparkData && <Sparkline data={sparkData} color={a.orb} />}
    </div>
  </div>
  );
}
