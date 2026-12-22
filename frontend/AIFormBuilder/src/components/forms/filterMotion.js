/* Movimiento compartido del filtro de formularios (panel «Tus
   formularios», Mis Formularios y escaparate de la portada), aplicado
   por `FormsGrid` en dos fases para que ninguna tarjeta se solape con
   otra al filtrar:
   1. Salida: solo las tarjetas que el filtro retira de verdad (ya no
      están en la lista) se funden en su sitio, sin que nada se mueva.
      Las que persisten —aunque cambien de celda— se quedan visibles y
      reacomodan al instante al relevo, así no hay salida + entrada (la
      repetición que se veía al cambiar de filtro).
   2. Relevo: las retiradas salen del DOM, las que persisten ya están en
      su celda y las nuevas entran fundiéndose.
   Deslizar las tarjetas por la rejilla (FLIP/`layout`) cruzaba sus
   trayectorias y las solapaba entre sí, así que el cambio de celda se
   hace invisible, nunca en tránsito. Entrar/salir con curva suave y
   simétrica (arranca y termina despacio: nada de saltos al principio)
   y tiempos breves (sin cola entre salida y entrada): la salida y la
   entrada usan el mismo recorrido, con movimiento reducido conservan
   solo un fundido más corto
   y sin desplazamiento. */

export const FILTER_EASE_OUT = [0.23, 1, 0.32, 1];

export function getFilterMotion(reduceMotion, delay = 0) {
  const duration = reduceMotion ? 0.12 : 0.24;
  const enterTransform = reduceMotion
    ? "translateY(0px) scale(1)"
    : "translateY(8px) scale(0.99)";
  const exitTransform = reduceMotion
    ? "translateY(0px) scale(1)"
    : enterTransform;

  return {
    initial: { opacity: 0, transform: enterTransform },
    animate: {
      opacity: 1,
      transform: "translateY(0px)",
      transition: {
        duration,
        ease: FILTER_EASE_OUT,
        delay: reduceMotion ? 0 : delay,
      },
    },
    exit: {
      opacity: 0,
      transform: exitTransform,
      transition: { duration, ease: FILTER_EASE_OUT },
    },
  };
}

/* El relevo comienza cuando acaba el fundido de salida. Las nuevas
   tarjetas entran con una cascada breve para que el conjunto se lea fluido
   sin añadir una pausa perceptible entre categorías. */
export const FILTER_EXIT_SECONDS = 0.24;
export const FILTER_GRID_EXIT_MS = 260;
export const FILTER_ENTER_SECONDS = 0.26;
export const FILTER_ENTER_FROM = "translateY(8px) scale(0.99)";
export const FILTER_EXIT_TO = FILTER_ENTER_FROM;
export const FILTER_REST = "translateY(0px) scale(1)";
