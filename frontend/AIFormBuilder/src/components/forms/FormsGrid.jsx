import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  FILTER_EASE_CALM,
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
 * Tarjetas que deben fundirse en su sitio antes del relevo: las que el
 * nuevo filtro retira y las que permanecen pero cambian de índice
 * (de celda). Al fundirse invisibles, su cambio de celda no se ve
 * nunca en tránsito: ninguna trayectoria cruza a otra tarjeta.
 */
function computeLeavingIds(current, next, getId) {
  const nextIndexById = new Map(next.map((form, index) => [getId(form), index]));
  const leaving = new Set();
  current.forEach((form, index) => {
    const id = getId(form);
    const nextIndex = nextIndexById.get(id);
    if (nextIndex === undefined || nextIndex !== index) leaving.add(id);
  });
  return leaving;
}

/**
 * Rejilla de formularios con filtrado en dos fases, sin solapamientos
 * (compartida por el panel «Tus formularios», Mis Formularios y el
 * escaparate de la portada):
 *
 * 1. Salida: las tarjetas que el filtro retira o recoloca se funden en
 *    su sitio (`leavingIds`); las que no cambian no se mueven y las
 *    nuevas aún no existen. Nada cambia de celda en esta fase.
 * 2. Relevo: al terminar la salida, las retiradas salen del DOM, las
 *    recolocadas ya están en su nueva celda fundiéndose al entrar
 *    junto con las nuevas, y las quietas no se han enterado.
 *
 * Deslizar las tarjetas por la rejilla cruzaba sus trayectorias y las
 * solapaba (salientes flotando, recolocadas cruzándose entre sí o con
 * las entrantes), así que aquí el cambio de celda es invisible. Los
 * cambios de contenido sin cambio de lista (refrescos SSE) pasan
 * directos: solo se comparan ids e índices. Con movimiento reducido
 * no hay fases: relevo inmediato y fundido rápido sin desplazamiento.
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

  useEffect(() => {
    latestRef.current = forms;
  }, [forms]);

  useEffect(() => {
    setBooted(true);
  }, []);

  useEffect(() => {
    const current = renderedRef.current;
    const leaving = computeLeavingIds(current, forms, getId);

    if (reduceMotion || leaving.size === 0) {
      if (exitTimerRef.current !== null) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      setLeavingIds(EMPTY_SET);
      if (renderedRef.current !== forms) {
        renderedRef.current = forms;
        setRendered(forms);
      }
      return undefined;
    }

    // Fase de salida. Si ya está en curso (clic rápido sobre clic), el
    // conjunto se recalcula contra la lista más reciente y el relevo
    // programado aplica esa misma lista: quien ya no sale ni se mueve
    // vuelve a fundirse visible en su sitio.
    setLeavingIds(leaving);
    if (exitTimerRef.current === null) {
      exitTimerRef.current = setTimeout(() => {
        exitTimerRef.current = null;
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
                      ease: FILTER_EASE_CALM,
                    },
                  }
                : {
                    opacity: 1,
                    transform: FILTER_REST,
                    transition: {
                      duration: reduceMotion ? 0.12 : FILTER_ENTER_SECONDS,
                      ease: FILTER_EASE_CALM,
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
