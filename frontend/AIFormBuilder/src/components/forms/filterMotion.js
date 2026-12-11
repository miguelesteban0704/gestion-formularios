/* Movimiento compartido del filtro de formularios (panel «Tus
   formularios», Mis Formularios y escaparate de la portada), aplicado
   por `FormsGrid` en dos fases para que ninguna tarjeta se solape con
   otra al filtrar:
   1. Salida: las tarjetas que el filtro retira —y las que cambian de
      celda— se funden en su sitio, sin que nada se mueva.
   2. Relevo: las retiradas salen del DOM, las que cambian de celda ya
      están en la suya y se funden al entrar junto con las nuevas.
   Deslizar las tarjetas por la rejilla (FLIP/`layout`) cruzaba sus
   trayectorias y las solapaba entre sí, así que el cambio de celda se
   hace invisible, nunca en tránsito. Entrar/salir con curva suave y
   simétrica (arranca y termina despacio: nada de saltos al principio)
   y tiempos calmados (fundidos largos, desplazamiento corto): la
   salida tarda más que la entrada porque es lo primero que se ve al
   cambiar de filtro. Con movimiento reducido: solo opacidad, rápido
   y sin desplazamiento. */

export const FILTER_EASE_CALM = [0.65, 0, 0.35, 1];

export function getFilterMotion(reduceMotion, delay = 0) {
  const duration = reduceMotion ? 0.12 : 0.5;
  const enterTransform = reduceMotion
    ? "translateY(0px) scale(1)"
    : "translateY(8px) scale(0.99)";
  const exitTransform = reduceMotion
    ? "translateY(0px) scale(1)"
    : "translateY(-4px) scale(0.99)";

  return {
    initial: { opacity: 0, transform: enterTransform },
    animate: {
      opacity: 1,
      transform: "translateY(0px)",
      transition: {
        duration,
        ease: FILTER_EASE_CALM,
        delay: reduceMotion ? 0 : delay,
      },
    },
    exit: {
      opacity: 0,
      transform: exitTransform,
      transition: { duration, ease: FILTER_EASE_CALM },
    },
  };
}

/* Tiempos de la coreografía en dos fases de `FormsGrid` (calmados a
   propósito: sin solapes pero aún se sentía brusco y rápido): la
   salida se funde en 0,5 s y el relevo llega a los 530 ms (con
   margen), momento en el que las tarjetas ya están invisibles en su
   celda antigua. La entrada (nuevas y recolocadas) se funde en
   0,6 s escalonada. El desplazamiento acompaña en corto (8 px al
   entrar, −4 px al salir, escala 0,99): manda el fundido. */
export const FILTER_EXIT_SECONDS = 0.5;
export const FILTER_GRID_EXIT_MS = 530;
export const FILTER_ENTER_SECONDS = 0.6;
export const FILTER_ENTER_FROM = "translateY(8px) scale(0.99)";
export const FILTER_EXIT_TO = "translateY(-4px) scale(0.99)";
export const FILTER_REST = "translateY(0px) scale(1)";
