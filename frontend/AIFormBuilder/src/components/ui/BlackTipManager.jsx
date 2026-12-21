import { useEffect } from "react";
import "./black-tip.css";

/**
 * Gestor global del tooltip negro premium.
 *
 * El sitio tenía decenas de `title="…"` nativos repartidos en botones,
 * badges y textos truncados de cada página: el navegador los pintaba con
 * su cuadro negro por defecto, imposible de estilar. Este gestor único,
 * montado en la raíz de la app, intercepta el hover/foco sobre cualquier
 * elemento con `title`, lo retira temporalmente (para que el nativo no
 * compita) y muestra en su lugar una sola caja `.bk-tip` en portal —
 * negro y blanco, pero con el acabado de `black-tip.css`— anclada al
 * elemento, con volteo arriba/abajo, clamp al viewport y flecha al centro.
 *
 * Los elementos envueltos en `<BlackTip>` llevan `data-bk-anchor` y quedan
 * fuera: ese componente se pinta solo, con Motion. Todo lo demás —celdas
 * de mapas de calor, spans truncados dentro de grids, botones con
 * posicionamiento propio— conserva su `title` en el código y aun así deja
 * de mostrar el tooltip del navegador en cualquier página.
 *
 * Imperativo a propósito: cero re-renders, un único nodo reutilizado y
 * `textContent` (el texto viaja como texto, nunca como HTML).
 */

const GAP = 8;
const HOVER_DELAY = 420;
const FOCUS_DELAY = 180;

export function BlackTipManager() {
  useEffect(() => {
    if (typeof document === "undefined") return undefined;

    const root = document.createElement("div");
    root.id = "bk-tip-root";
    const tip = document.createElement("div");
    tip.className = "bk-tip";
    tip.setAttribute("role", "tooltip");
    tip.style.display = "none";
    const shine = document.createElement("span");
    shine.className = "bk-tip-shine";
    shine.setAttribute("aria-hidden", "true");
    const textEl = document.createElement("span");
    textEl.className = "bk-tip-text";
    const arrow = document.createElement("span");
    arrow.className = "bk-tip-arrow";
    arrow.setAttribute("aria-hidden", "true");
    tip.append(shine, textEl, arrow);
    root.appendChild(tip);
    document.body.appendChild(root);

    let timer = null;
    let currentEl = null;
    let currentText = "";

    const restore = () => {
      if (currentEl?.isConnected && currentEl.getAttribute("title") == null) {
        currentEl.setAttribute("title", currentText);
      }
    };

    const hide = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      tip.style.display = "none";
      tip.classList.remove("bk-tip--in");
      restore();
      currentEl = null;
      currentText = "";
    };

    const place = (anchorEl) => {
      const anchor = anchorEl.getBoundingClientRect();
      if (!anchor.width && !anchor.height) return;
      const width = tip.offsetWidth;
      const height = tip.offsetHeight;
      if (!width || !height) return;

      const side =
        anchor.top >= height + GAP || window.innerHeight - anchor.bottom < height + GAP
          ? "top"
          : "bottom";
      let x = anchor.left + anchor.width / 2 - width / 2;
      x = Math.max(8, Math.min(window.innerWidth - width - 8, x));
      const y =
        side === "top"
          ? Math.max(8, anchor.top - height - GAP)
          : Math.min(window.innerHeight - height - 8, anchor.bottom + GAP);

      tip.dataset.side = side;
      tip.style.left = `${x}px`;
      tip.style.top = `${y}px`;
      const arrowX = Math.max(12, Math.min(width - 12, anchor.left + anchor.width / 2 - x));
      arrow.dataset.side = side;
      arrow.style.left = `${arrowX}px`;
      arrow.style.top = side === "top" ? "100%" : "0";
      tip.style.transformOrigin = `${arrowX}px ${side === "top" ? "100%" : "0"}`;
    };

    const show = () => {
      if (!currentEl?.isConnected || !currentText) return;
      textEl.textContent = currentText;
      tip.style.position = "fixed";
      tip.style.zIndex = "200";
      tip.style.left = "0px";
      tip.style.top = "0px";
      tip.style.visibility = "hidden";
      tip.style.display = "block";
      place(currentEl);
      // Reinicia la animación de entrada en cada apertura.
      tip.classList.remove("bk-tip--in");
      void tip.offsetWidth;
      tip.style.visibility = "";
      tip.classList.add("bk-tip--in");
    };

    // Toma el elemento titulado y le quita el `title` al momento: el nativo
    // tarda más que nuestro delay, así que nunca llega a aparecer.
    const schedule = (el, delay) => {
      if (!el || el === currentEl) return;
      hide();
      currentEl = el;
      currentText = el.getAttribute("title") || "";
      if (!currentText.trim()) {
        currentEl = null;
        return;
      }
      el.removeAttribute("title");
      timer = setTimeout(show, delay);
    };

    const findTitled = (target) => {
      if (!(target instanceof Element)) return null;
      if (target.closest("#bk-tip-root")) return null;
      const el = target.closest("[title]");
      if (!el || el.closest("[data-bk-anchor]")) return null;
      const text = el.getAttribute("title");
      return text?.trim() ? el : null;
    };

    const onMouseOver = (e) => {
      // Ya hay uno en curso y el puntero sigue dentro de ese elemento
      // (cuyo `title` ya retiramos): no reprogramar.
      if (currentEl && e.target instanceof Node && currentEl.contains(e.target)) return;
      const el = findTitled(e.target);
      if (el) schedule(el, HOVER_DELAY);
      else if (currentEl) hide();
    };

    const onMouseOut = (e) => {
      if (!currentEl) return;
      if (e.relatedTarget instanceof Node && currentEl.contains(e.relatedTarget)) return;
      if (e.target instanceof Node && currentEl.contains(e.target)) hide();
    };

    const onFocusIn = (e) => {
      if (currentEl && e.target instanceof Node && currentEl.contains(e.target)) return;
      schedule(findTitled(e.target), FOCUS_DELAY);
    };

    const onFocusOut = (e) => {
      if (!currentEl) return;
      if (e.relatedTarget instanceof Node && currentEl.contains(e.relatedTarget)) return;
      hide();
    };

    const onKey = (e) => {
      if (e.key === "Escape") hide();
    };

    document.addEventListener("mouseover", onMouseOver, true);
    document.addEventListener("mouseout", onMouseOut, true);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);

    return () => {
      document.removeEventListener("mouseover", onMouseOver, true);
      document.removeEventListener("mouseout", onMouseOut, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      hide();
      root.remove();
    };
  }, []);

  return null;
}
