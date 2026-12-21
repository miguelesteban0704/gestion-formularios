import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "../../lib/utils.js";
import "./black-tip.css";

/**
 * Tooltip NEGRO premium para etiquetas simples (botones de icono, badges,
 * pills, chips): sustituye al `title` nativo del navegador —el cuadro
 * negro por defecto— con la misma seña (fondo negro, letra blanca) pero
 * con acabado moderno. El diseño vive en `black-tip.css` (`.bk-tip`).
 *
 * NO es el tooltip de cristal de las tarjetas KPI (`Tooltip.jsx` /
 * `.cr-tooltip`): aquel explica métricas con lista de definiciones y sigue
 * al acento; este solo nombra algo simple y por eso va en negro cerrado,
 * sin tinte. Ambos conviven a propósito.
 *
 * Contrato mínimo, pensado para envolver sin romper el layout: el ancla
 * es un `span.inline-flex` (admite `className` para sitios donde el hijo
 * necesita `min-w-0`/`max-w-full` o posicionamiento propio). Sin texto no
 * monta nada. Voltea arriba/abajo según el espacio, sujeta la flecha al
 * centro del ancla y se cierra al hacer scroll, redimensionar o pulsar Esc.
 */

const GAP = 8;
const EASE_OUT = [0.23, 1, 0.32, 1];

export function BlackTip({
  label,
  content,
  children,
  side = "top",
  align = "center",
  delay = 380,
  disabled = false,
  className,
  contentClassName,
  maxWidth = 280,
}) {
  const text = content ?? label;
  const id = useId();
  const anchorRef = useRef(null);
  const tipRef = useRef(null);
  const timer = useRef(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [actualSide, setActualSide] = useState(side === "bottom" ? "bottom" : "top");
  const [arrowStyle, setArrowStyle] = useState({});
  const [origin, setOrigin] = useState("50% 100%");

  const show = () => {
    if (disabled || !text) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setOpen(false);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  // Si el disparador se deshabilita o pierde el texto (p. ej. el menú
  // se abre y el FabSpeedDial pasa disabled={open}), cerrar el tooltip
  // al instante para que no quede flotando ni interfiera con el clic.
  useEffect(() => {
    if (disabled || !text) hide();
  }, [disabled, text]);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;
    const anchor = anchorRef.current.getBoundingClientRect();
    const tip =
      tipRef.current?.getBoundingClientRect() || { width: Math.min(maxWidth, 180), height: 34 };

    const chosen =
      side === "bottom"
        ? window.innerHeight - anchor.bottom >= tip.height + GAP || anchor.top < tip.height + GAP
          ? "bottom"
          : "top"
        : anchor.top >= tip.height + GAP || window.innerHeight - anchor.bottom < tip.height + GAP
          ? "top"
          : "bottom";
    setActualSide(chosen);

    let x = 0;
    let y = 0;
    if (chosen === "top") y = anchor.top - tip.height - GAP;
    else y = anchor.bottom + GAP;
    if (align === "start") x = anchor.left;
    else if (align === "end") x = anchor.right - tip.width;
    else x = anchor.left + anchor.width / 2 - tip.width / 2;

    x = Math.max(8, Math.min(window.innerWidth - tip.width - 8, x));
    y = Math.max(8, Math.min(window.innerHeight - tip.height - 8, y));
    setCoords({ x, y });

    // La flecha (y el origen de la escala) apuntan al centro del ancla,
    // aunque el clamp haya desplazado la caja.
    const arrowX = Math.max(12, Math.min(tip.width - 12, anchor.left + anchor.width / 2 - x));
    setArrowStyle({
      left: `${arrowX}px`,
      top: chosen === "top" ? "100%" : "0",
    });
    setOrigin(`${arrowX}px ${chosen === "top" ? "100%" : "0"}`);
  }, [open, side, align, maxWidth, text]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!text) return children;

  const offsetY = actualSide === "top" ? 4 : -4;

  return (
    <>
      <span
        ref={anchorRef}
        data-bk-anchor="true"
        aria-describedby={open ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onPointerDown={hide}
        className={cn("inline-flex", className)}
      >
        {children}
      </span>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={tipRef}
                id={id}
                role="tooltip"
                initial={{ opacity: 0, scale: 0.96, y: offsetY, filter: "blur(3px)" }}
                animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
                exit={{
                  opacity: 0,
                  scale: 0.98,
                  y: offsetY,
                  filter: "blur(2px)",
                  transition: { duration: 0.12, ease: EASE_OUT },
                }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                style={{
                  position: "fixed",
                  left: coords.x,
                  top: coords.y,
                  maxWidth,
                  zIndex: 120,
                  transformOrigin: origin,
                }}
                className={cn("bk-tip pointer-events-none select-none", contentClassName)}
              >
                <span className="bk-tip-shine" aria-hidden="true" />
                <span className="bk-tip-text">{text}</span>
                <span aria-hidden="true" className="bk-tip-arrow" data-side={actualSide} style={arrowStyle} />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
