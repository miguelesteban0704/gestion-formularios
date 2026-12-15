/* Coordenadas del cursor como variables CSS (--fn-mx/--fn-my/--fn-px/--fn-py)
 * sobre la propia fila: el tilt 3D, el resplandor especular y el destello del
 * tubo de cristal (Funnel y desglose de preguntas) se pintan solo con CSS,
 * sin estado de React ni re-render al mover el ratón.
 *
 * Como mucho una escritura por frame: `pointermove` puede disparar decenas
 * de eventos entre dos frames, y cada uno leía `getBoundingClientRect()`
 * (layout) y escribía 4 variables (recalc de estilo de la fila). Ahora el
 * evento solo guarda las coordenadas y pide un rAF; el rect y las variables
 * se calculan una vez por frame, y al salir de la fila se cancela lo
 * pendiente y se limpian las variables. */
const clamp01 = (n) => Math.min(1, Math.max(0, n));

const pending = new WeakMap();

function flush(el, entry) {
  entry.frame = 0;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const x = clamp01((entry.x - r.left) / r.width);
  const y = clamp01((entry.y - r.top) / r.height);
  el.style.setProperty("--fn-mx", (x * 2 - 1).toFixed(3));
  el.style.setProperty("--fn-my", (y * 2 - 1).toFixed(3));
  el.style.setProperty("--fn-px", `${(x * 100).toFixed(1)}%`);
  el.style.setProperty("--fn-py", `${(y * 100).toFixed(1)}%`);
}

export function handleCursorMove(e) {
  const el = e.currentTarget;
  if (!el) return;
  let entry = pending.get(el);
  if (!entry) {
    entry = { x: 0, y: 0, frame: 0 };
    pending.set(el, entry);
  }
  entry.x = e.clientX;
  entry.y = e.clientY;
  if (!entry.frame) {
    entry.frame = window.requestAnimationFrame(() => flush(el, entry));
  }
}

export function handleCursorLeave(e) {
  const el = e.currentTarget;
  if (!el) return;
  const entry = pending.get(el);
  if (entry?.frame) {
    window.cancelAnimationFrame(entry.frame);
    entry.frame = 0;
  }
  ["--fn-mx", "--fn-my", "--fn-px", "--fn-py"].forEach((k) => el.style.removeProperty(k));
}

export const cursorPointerProps = {
  onPointerMove: handleCursorMove,
  onPointerLeave: handleCursorLeave,
};
