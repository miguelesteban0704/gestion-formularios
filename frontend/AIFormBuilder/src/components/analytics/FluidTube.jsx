import { cn } from "../../lib/utils.js";
import "./PrismBars.css";

/* ────────────────────────────────────────────────────────────────────────
   FluidTube — el tubo de cristal del embudo de conversión (Funnel), tal
   cual: doble pared, canal interior, fluido con degradado --fd→--fb→--fl,
   cáustica bajo el tubo, vidrio frontal con destello que sigue al cursor.
   Lo comparten el desglose de preguntas (PrismBars) y las filas de escala
   (Importancia/Likert en QuestionChart) para que TODO el desglose se lea
   con el mismo diseño que «Tasa de conversión».

   Adaptación a escala: el embudo tiene 3 filas y puede permitirse un
   resorte de Framer + un filtro SVG de turbulencia por fila; el desglose
   puede tener un centenar de filas en la página. Aquí el llenado es una
   sola animación CSS de entrada (sin JS por fila) y los acentos en
   movimiento (barrido, burbujas) solo corren al hover de su fila: el
   aspecto es el mismo, el coste al hacer scroll no. Con
   `prefers-reduced-motion` la hoja PrismBars.css apaga las animaciones
   y queda el ancho exacto.

   El color NO vive aquí: la fila fija --fl/--fb/--fd (de PrismPalette) en
   su style, y el CSS de `.fn-*` pinta el resto.
   `pct` es el % EXACTO que mide el fluido (sin mínimo visual): en el
   desglose, una barra al 3 % con píldora «0 %» mentiría sobre el dato.
   ──────────────────────────────────────────────────────────────────────── */

/* Micro-burbujas cerca de la punta del fluido (las mismas que el embudo). */
const BUBBLES = [
  { r: 10, s: 2, d: 2.6, t: 0 },
  { r: 20, s: 3, d: 3.4, t: 0.9 },
  { r: 34, s: 2, d: 3.1, t: 1.7 },
];

const clampPct = (n) => Math.min(100, Math.max(0, Number(n) || 0));

/**
 * Modo simple: un fluido de un color que llena `pct`%.
 * Modo `segments`: [{ pct, pal }] — reparto apilado (Matriz Likert) dentro
 * del mismo tubo; el fondo sigue siendo el canal de cristal.
 */
export function FluidTube({ pct = 0, segments = null, index = 0, className }) {
  const total = segments
    ? segments.reduce((s, seg) => s + clampPct(seg.pct), 0)
    : clampPct(pct);

  return (
    <span className={cn("fn-tube qb-tube", className)} aria-hidden="true">
      <span className="fn-caustic" style={{ width: `${total}%` }} />
      <span className="fn-chan">
        {segments ? (
          <span className="qb-segments">
            {segments.map((seg, i) =>
              clampPct(seg.pct) > 0 ? (
                <span
                  key={i}
                  className="qb-seg"
                  style={{
                    width: `${clampPct(seg.pct)}%`,
                    background: `linear-gradient(90deg, ${seg.pal.deep}, ${seg.pal.base} 60%, ${seg.pal.light})`,
                  }}
                />
              ) : null,
            )}
            <span className="fn-core" />
            <span className="fn-spec" />
            <span className="fn-depth" />
          </span>
        ) : (
          <span
            className="fn-fluid qb-fluid"
            style={{
              width: `${total}%`,
              "--qb-w": `${total}%`,
              animationDelay: `${Math.min(index, 6) * 70}ms`,
            }}
          >
            <span className="fn-sweep" />
            <span className="fn-core" />
            <span className="fn-spec" />
            <span className="fn-depth" />
            {total >= 4 &&
              BUBBLES.map((b, i) => (
                <span
                  key={i}
                  className="fn-bubble"
                  style={{ "--r": `${b.r}px`, "--s": `${b.s}px`, "--d": `${b.d}s`, "--t": `${b.t}s` }}
                />
              ))}
            {total >= 3 && <span className="fn-meniscus" />}
          </span>
        )}
      </span>
      <span className="fn-front">
        <span className="fn-glint" />
      </span>
    </span>
  );
}
