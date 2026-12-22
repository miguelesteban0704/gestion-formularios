import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  FILTER_EASE_OUT,
  FILTER_ENTER_FROM,
  FILTER_ENTER_SECONDS,
  FILTER_EXIT_SECONDS,
  FILTER_EXIT_TO,
  FILTER_GRID_EXIT_MS,
  FILTER_REST,
  getFilterMotion,
} from "./filterMotion.js";

const defaultGetId = (form) => form._id ?? form.id;
const EMPTY_SET = new Set();

/**
 * Tarjetas que deben fundirse en su sitio antes del relevo: solo las que
 * el nuevo filtro retira de verdad (ya no están en la lista). Las que
 * persisten —incluso si cambian de celda— se quedan visibles: su cambio
 * de celda es instantáneo al relevo y nunca parpadean (no hay salida +
 * entrada, la repetición que se veía al cambiar de filtro). Así ninguna
 * trayectoria cruza a otra tarjeta.
 */
function computeLeavingIds(current, next, getId) {
  const nextIds = new Set(next.map(getId));
  const leaving = new Set();
  current.forEach((form) => {
    // Solo se retira de verdad: quien sigue en la lista (aunque cambie de
    // celda) se queda visible y reacomoda su celda al instante al relevo.
    // Así no hay salida + entrada (parpadeo/repetición) en las tarjetas que
    // persisten al cambiar de filtro.
    if (!nextIds.has(getId(form))) leaving.add(getId(form));
  });
  return leaving;
}

/**
 * Rejilla de formularios con filtrado en dos fases, sin solapamientos
 * (compartida por el panel «Tus formularios», Mis Formularios y el
 * escaparate de la portada):
 *
 * 1. Salida: solo las tarjetas que el filtro retira de verdad (ya no
 *    están en la lista) se funden en su sitio (`leavingIds`). Las que
 *    persisten, aunque cambien de celda, se quedan visiblemente quietas;
 *    nada cambia de celda en esta fase y las nuevas aún no existen.
 * 2. Relevo: al terminar la salida, las retiradas salen del DOM, las
 *    que persisten ya están en su nueva celda (sin animación, sin
 *    parpadeo) y las nuevas entran fundiéndose, y las quietas no se
 *    han enterado.
 *
 * Antes las que cambiaban de celda también se fundían y volvían a
 * entrar al relevo (salida + entrada = parpadeo/repetición de la
 * entrada). Ahora solo desaparecen las que se retiran de verdad; el
 * resto reacomoda su celda al instante sin animar su posición, porque
 * deslizar las tarjetas cruzaba trayectorias y las solapaba.
 *
 * @param {Array} forms lista ya filtrada (orden incluido)
 * @param {string} className clases de la rejilla
 * @param {Function} getId identificador estable de tarjeta
 * @param {ReactNode} empty nodo para cuando no queda ninguna tarjeta
 * @param {Function} children render(prop) → tarjeta (form, index)
 */
export function FormsGrid({
  forms = [],
  className = "",
  getId = defaultGetId,
  empty = null,
  children,
}) {
  const reduceMotion = useReducedMotion();
  const [rendered, setRendered] = useState(forms);
  const [leavingIds, setLeavingIds] = useState(EMPTY_SET);
  // La primera carga no anima (los skeletons ya cubrieron la espera);
  // `initial` solo se lee al montar, así que basta este interruptor.
  const [booted, setBooted] = useState(false);

  const renderedRef = useRef(forms);
  const latestRef = useRef(forms);
  const exitTimerRef = useRef(null);
  // Mientras una salida está en curso (timer programado), ninguna nueva
  // entrega de `forms` puede revertirla ni sacar a las tarjetas del estado
  // `leaving` antes de tiempo: eso haría que las tarjetas que se van
  // vuelvan a aparecer (entrada fantasma) y luego salgan de nuevo —la
  // repetición que se veía al cambiar de filtro—.
  const exitingRef = useRef(false);

  useEffect(() => {
    latestRef.current = forms;
  }, [forms]);

  useEffect(() => {
    setBooted(true);
  }, []);

  useEffect(() => {
    // Si una salida ya está en curso, ignora esta entrega: esperamos a que
    // el relevo termine y aplique la lista final.
    if (exitingRef.current) return undefined;

    const current = renderedRef.current;

    // Si el conjunto de ids no cambió, no hay transición que hacer: ignora
    // entregas duplicadas de `forms` (snapshot y datos reales pueden
    // llegar por separado).
    const currentIds = current.map(getId);
    const nextIds = forms.map(getId);
    const sameSet =
      currentIds.length === nextIds.length &&
      currentIds.every((id, i) => id === nextIds[i]);

    if (sameSet) {
      if (exitTimerRef.current !== null) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      setLeavingIds(EMPTY_SET);
      renderedRef.current = forms;
      setRendered(forms);
      return undefined;
    }

    const leaving = computeLeavingIds(current, forms, getId);

    if (reduceMotion || leaving.size === 0) {
      if (exitTimerRef.current !== null) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      setLeavingIds(EMPTY_SET);
      renderedRef.current = forms;
      setRendered(forms);
      return undefined;
    }

    // Fase de salida: solo las tarjetas que dejan de estar en la lista
    // se funden en su sitio. Las que persisten (aunque cambien de celda)
    // se quedan visibles y reacomodan al instante al relevo, así no hay
    // salida + entrada (repetición) al cambiar de filtro.
    exitingRef.current = true;
    setLeavingIds(leaving);
    if (exitTimerRef.current === null) {
      exitTimerRef.current = setTimeout(() => {
        exitTimerRef.current = null;
        exitingRef.current = false;
        const latest = latestRef.current;
        renderedRef.current = latest;
        setRendered(latest);
        setLeavingIds(EMPTY_SET);
      }, FILTER_GRID_EXIT_MS);
    }
    return undefined;
    // getId suele ser estable o el defecto; la lista manda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forms, reduceMotion]);

  useEffect(
    () => () => {
      exitingRef.current = false;
      if (exitTimerRef.current !== null) clearTimeout(exitTimerRef.current);
    },
    [],
  );

  // Durante la salida, el contenido visible se refresca con los datos
  // más recientes de la misma tarjeta (p. ej. contadores por SSE).
  const latestById = useMemo(
    () => new Map(forms.map((form) => [getId(form), form])),
    [forms, getId],
  );
  const displayForms = useMemo(() => {
    if (leavingIds.size === 0) return rendered;
    return rendered.map((form) => latestById.get(getId(form)) ?? form);
  }, [rendered, leavingIds, latestById, getId]);

  if (displayForms.length === 0) {
    return (
      <motion.div key="forms-empty" {...getFilterMotion(reduceMotion)}>
        {empty}
      </motion.div>
    );
  }

  return (
    <div className={className}>
      {displayForms.map((form, index) => {
        const leaving = leavingIds.has(getId(form));
        return (
          <motion.div
            key={getId(form)}
            style={leaving ? { pointerEvents: "none" } : undefined}
            initial={
              !booted
                ? false
                : {
                    opacity: 0,
                    transform: reduceMotion ? FILTER_REST : FILTER_ENTER_FROM,
                  }
            }
            animate={
              leaving
                ? {
                    opacity: 0,
                    transform: reduceMotion ? FILTER_REST : FILTER_EXIT_TO,
                    transition: {
                      duration: FILTER_EXIT_SECONDS,
                      ease: FILTER_EASE_OUT,
                    },
                  }
                : {
                    opacity: 1,
                    transform: FILTER_REST,
                    transition: {
                      duration: reduceMotion ? 0.12 : FILTER_ENTER_SECONDS,
                      ease: FILTER_EASE_OUT,
                      delay: reduceMotion ? 0 : Math.min(index * 0.03, 0.12),
                    },
                  }
            }
          >
            {children(form, index)}
          </motion.div>
        );
      })}
    </div>
  );
}
