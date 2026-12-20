import { useEffect } from "react";

/**
 * Dueño único del halo y del tilt de `card-surface`.
 *
 * El hero pintaba su tarjeta spotlight con un `onMouseMove` por tarjeta. Al
 * extender ese diseño a todo el sitio, un listener por tarjeta sería una
 * pérdida de rendimiento innecesaria: basta UNO delegado en `document`, coalescido
 * a un frame con `requestAnimationFrame`, que escribe variables CSS en la
 * tarjeta que está bajo el cursor. El CSS decide qué se pinta con esas
 * variables; aquí no se re-renderiza React ni se lee el DOM más de una vez
 * por frame.
 *
 * Las exenciones viven en el mismo selector que la superficie del CSS, para
 * que una tarjeta no pueda inclinarse en un sitio y no en otro. Los
 * desplegables SÍ reciben halo y tilt: solo se apartan de la animación de
 * entrada, que ya traen la suya (`animate-scale-in`). Con movimiento reducido
 * no se registran los listeners: la tarjeta conserva su superficie, sin tilt.
 */

const CARD_SELECTOR =
  ".card-surface:not(.dashboard-nav-card):not(.form-card-lite):not(.card-surface--plain)";

const VARS = ["--spot-x", "--spot-y", "--spot-rx", "--spot-ry"];
const clampTilt = (value) => Math.max(-3, Math.min(3, value));

export function SpotlightSurfaceManager() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;

    let frame = null;
    let pending = null;
    let active = null;

    function clearCard(card) {
      if (!card) return;
      card.removeAttribute("data-spotlight");
      for (const variable of VARS) card.style.removeProperty(variable);
    }

    function release() {
      if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
      pending = null;
      clearCard(active);
      active = null;
    }

    function paint() {
      frame = null;
      const next = pending;
      pending = null;
      if (!next) return;
      if (active !== next.card) {
        clearCard(active);
        active = next.card;
        if (active) active.setAttribute("data-spotlight", "active");
      }
      if (!active) return;
      active.style.setProperty("--spot-x", `${next.x}px`);
      active.style.setProperty("--spot-y", `${next.y}px`);
      active.style.setProperty("--spot-rx", `${next.rx.toFixed(2)}deg`);
      active.style.setProperty("--spot-ry", `${next.ry.toFixed(2)}deg`);
    }

    function schedule(card, x = 0, y = 0, rx = 0, ry = 0) {
      pending = { card, x, y, rx, ry };
      if (frame === null) frame = requestAnimationFrame(paint);
    }

    function onPointerMove(event) {
      const card = event.target instanceof Element ? event.target.closest(CARD_SELECTOR) : null;
      if (!card) {
        if (active || pending?.card) schedule(null);
        return;
      }
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      schedule(
        card,
        x,
        y,
        clampTilt(-((y - rect.height / 2) / (rect.height / 2)) * 3),
        clampTilt(((x - rect.width / 2) / (rect.width / 2)) * 3),
      );
    }

    function onPointerOut(event) {
      if (event.relatedTarget === null) schedule(null);
    }

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("blur", release);

    return () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("blur", release);
      release();
    };
  }, []);

  return null;
}
