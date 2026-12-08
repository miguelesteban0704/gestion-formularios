import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  isValidElement,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Check, X, AlertTriangle, Info, Loader2, Undo2, ExternalLink, type LucideIcon } from "lucide-react";
import { LanguageContext } from "../../contexts/LanguageContext.jsx";
import { SuccessIcon } from "./animated-state-icons";
import { shouldMorph } from "./state-morph";
import {
  API_METHODS,
  registerApiRef,
  remove as removeToast,
  subscribe,
  getSnapshot,
  type ToastEntry,
  type ToastType,
} from "../../feedback/toastStore";
import {
  getNotifications,
  subscribeNotifications,
  dismiss as dismissNotification,
} from "../../feedback/notificationStore";
import type { AppNotification } from "../../feedback/types";
// Se conserva: otros componentes del sistema (Modal, botones…) usan sus `cr-*`.
import "./crystal.css";

/* ═══════════════════════════════════════════════════════════════════════
   Sistema de notificaciones — «Borde vivo» (presentación)
   El store (estado, temporizadores y API imperativa) vive en
   src/feedback/toastStore.ts. Este fichero solo dibuja: <Toaster/> y el
   contexto opcional <ToastProvider/> para compatibilidad con `sonner`.

   El filo de la tarjeta cuenta la historia (estilos `tt-*` en index.css):
     · llega  → el borde se dibuja alrededor de la tarjeta
     · corre  → se consume como una mecha durante `duration` (se pausa al
                pasar el ratón o enfocar)
     · carga  → un cometa de luz recorre el contorno
   El tono sale de la paleta semántica del tema; aquí no hay colores.
   ═══════════════════════════════════════════════════════════════════════ */

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const EASE_IN: [number, number, number, number] = [0.4, 0, 1, 1];

/* Lo que tarda en dibujarse el borde al entrar (debe coincidir con `tt-draw`
   en index.css): la mecha empieza a consumirse justo después. */
const DRAW_MS = 560;

/* ─── Icono por tipo (dentro de la gema) ──────────────────────────────── */
const TYPE: Record<ToastType, { icon: LucideIcon; stroke: number; spin?: boolean }> = {
  success: { icon: Check, stroke: 2.6 },
  error: { icon: X, stroke: 2.6 },
  warning: { icon: AlertTriangle, stroke: 2.3 },
  info: { icon: Info, stroke: 2.3 },
  loading: { icon: Loader2, stroke: 2.1, spin: true },
};
const typeMeta = (type: string) => TYPE[type as ToastType] || TYPE.info;
const toneOf = (type: string): ToastType => (type in TYPE ? (type as ToastType) : "info");

/* ─── Posiciones soportadas ──────────────────────────────────────────── */
/* `axis` define la dirección de la pila (columna) — imprescindible para
   que `items-*` alinee el toast al lado correcto. */
export const TOAST_POSITIONS = {
  "top-right": { box: "top-0 right-0 items-end", axis: "flex-col", from: { y: -18 } },
  "top-left": { box: "top-0 left-0 items-start", axis: "flex-col", from: { y: -18 } },
  "top-center": { box: "top-0 left-1/2 -translate-x-1/2 items-center", axis: "flex-col", from: { y: -18 } },
  "bottom-right": { box: "bottom-0 right-0 items-end", axis: "flex-col-reverse", from: { y: 18 } },
  "bottom-left": { box: "bottom-0 left-0 items-start", axis: "flex-col-reverse", from: { y: 18 } },
  "bottom-center": { box: "bottom-0 left-1/2 -translate-x-1/2 items-center", axis: "flex-col-reverse", from: { y: 18 } },
};

type PositionCfg = (typeof TOAST_POSITIONS)[keyof typeof TOAST_POSITIONS];

const ToastContext = createContext<typeof API_METHODS | null>(null);

/* ─── Piezas compartidas por toasts y notificaciones ──────────────────── */

/** El borde vivo. `rx` = radio de la tarjeta (20px) − 0.75px de inset. */
function Rim({
  timed = false,
  spinning = false,
  fuseKey,
  drainMs = 0,
}: {
  timed?: boolean;
  spinning?: boolean;
  fuseKey?: string;
  drainMs?: number;
}) {
  return (
    <svg className="tt-rim" aria-hidden="true" focusable="false">
      <rect className="tt-track" width="100%" height="100%" rx={19.25} pathLength={1} />
      {timed ? (
        <rect
          key={fuseKey}
          className="tt-fuse"
          width="100%"
          height="100%"
          rx={19.25}
          pathLength={1}
          style={{ "--tt-drain": `${drainMs}ms` } as CSSProperties}
        />
      ) : null}
      {spinning ? <rect className="tt-comet" width="100%" height="100%" rx={19.25} pathLength={1} /> : null}
    </svg>
  );
}

/** La gema: cuadrado de cristal teñido con el icono dentro. */
function Gem({ children }: { children: ReactNode }) {
  return (
    <span className="tt-gem" aria-hidden="true">
      <span className="tt-halo" />
      <span className="tt-core">{children}</span>
    </span>
  );
}

function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="tt-close">
      <X className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

function ToastItem({
  toast,
  onDismiss,
  from,
}: {
  toast: ToastEntry;
  onDismiss: (id: string) => void;
  from: { y: number };
}) {
  const meta = typeMeta(toast.type);
  const tone = toneOf(toast.type);
  const lang = useContext(LanguageContext);
  const closeLabel = lang?.t?.("close") || "Cerrar notificación";
  const reduceMotion = useReducedMotion();

  const [paused, setPaused] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remainingRef = useRef(toast.duration);
  const startRef = useRef(Date.now());
  // La cuenta atrás se pausa mientras haya puntero encima O foco dentro; dos
  // banderas y una sola función idempotente evitan restar el tiempo dos veces.
  const pointerRef = useRef(false);
  const focusRef = useRef(false);
  const pausedRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  };
  const startTimer = (ms: number) => {
    clearTimer();
    startRef.current = Date.now();
    remainingRef.current = ms;
    timerRef.current = setTimeout(() => onDismiss(toast.id), ms);
  };

  // `version` reinicia la cuenta atrás cuando el toast se actualiza en el sitio
  // (si está pausado, queda a la espera con el tiempo completo).
  useEffect(() => {
    if (toast.duration <= 0) return undefined;
    if (pausedRef.current) {
      remainingRef.current = toast.duration;
      startRef.current = Date.now();
    } else {
      startTimer(toast.duration);
    }
    return clearTimer;
  }, [toast.duration, toast.version]);

  const syncPause = () => {
    const next = pointerRef.current || focusRef.current;
    if (next === pausedRef.current) return;
    pausedRef.current = next;
    setPaused(next);
    if (next) {
      clearTimer();
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startRef.current));
    } else if (remainingRef.current > 0) {
      startTimer(remainingRef.current);
    }
  };

  const isError = toast.type === "error";

  // Icono: componente del tipo, o el que pase el consumidor (elemento o componente).
  //
  // El par cargando→éxito es un SOLO icono que se transforma en su sitio: la
  // misma instancia pasa de anillo girando a tick dibujándose. Si se montara
  // un icono distinto al resolver, el ojo vería un salto en el mejor de los
  // casos; con el morph, la operación se lee como confirmada. El resto de
  // tipos (error, aviso, info) no tienen con qué transformarse y siguen con
  // lucide, que además ya es el lenguaje de la gema.
  const morph = shouldMorph(toast.type, Boolean(toast.icon));
  const iconNode: ReactNode = (() => {
    if (!toast.icon) {
      return morph ? (
        <SuccessIcon active={toast.type === "success"} size={24} strokeWidth={2.8} className="tt-glyph" />
      ) : (
        (() => {
          const I = meta.icon;
          return (
            <I
              className={`tt-glyph h-[18px] w-[18px]${meta.spin ? " animate-spin motion-reduce:animate-none" : ""}`}
              strokeWidth={meta.stroke}
            />
          );
        })()
      );
    }
    if (isValidElement(toast.icon as {} | null)) return toast.icon as ReactNode;
    const C = toast.icon as ComponentType<{ className?: string; strokeWidth?: number }>;
    return <C className="tt-glyph h-[18px] w-[18px]" strokeWidth={meta.stroke} />;
  })();

  const body = (
    <>
      <div className="tt-head">
        <p className="tt-title">{toast.title}</p>
        {toast.badge && <span className="tt-badge">{toast.badge}</span>}
      </div>
      {toast.description && <div className="tt-desc">{toast.description}</div>}
      {(toast.action || toast.secondaryAction) && (
        <div className="tt-actions">
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick?.();
                if (toast.action?.dismiss !== false) onDismiss(toast.id);
              }}
              className="tt-action"
            >
              {toast.action.label === "Deshacer" ? (
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : toast.action.label === "Ver más" ? (
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              ) : null}
              {toast.action.label}
            </button>
          )}
          {toast.secondaryAction && (
            <button
              type="button"
              onClick={() => {
                toast.secondaryAction?.onClick?.();
                onDismiss(toast.id);
              }}
              className="tt-link"
            >
              {toast.secondaryAction.label}
            </button>
          )}
        </div>
      )}
    </>
  );

  const initial = reduceMotion ? { opacity: 0 } : { opacity: 0, y: from.y, scale: 0.95, filter: "blur(8px)" };
  const animate = reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" };
  const exit = reduceMotion
    ? { opacity: 0, transition: { duration: 0.12 } }
    : {
        opacity: 0,
        y: from.y > 0 ? 12 : -12,
        scale: 0.98,
        filter: "blur(6px)",
        transition: { duration: 0.18, ease: EASE_IN },
      };

  return (
    <motion.div
      layout
      initial={initial}
      animate={animate}
      exit={exit}
      transition={{ type: "spring", stiffness: 420, damping: 30, mass: 0.9 }}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
      data-tt-tone={tone}
      data-paused={paused}
      onMouseEnter={() => {
        pointerRef.current = true;
        syncPause();
      }}
      onMouseLeave={() => {
        pointerRef.current = false;
        syncPause();
      }}
      onFocus={() => {
        focusRef.current = true;
        syncPause();
      }}
      onBlur={() => {
        focusRef.current = false;
        syncPause();
      }}
      className="tt-card"
    >
      <span className="tt-grain" aria-hidden="true" />
      <Rim
        timed={toast.duration > 0 && !meta.spin}
        spinning={Boolean(meta.spin)}
        fuseKey={`${toast.id}-${toast.version}`}
        drainMs={Math.max(toast.duration - DRAW_MS, 240)}
      />

      <Gem>{iconNode}</Gem>

      <div className="tt-body">
        {toast.version > 1 ? (
          <motion.div
            key={toast.version}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE }}
          >
            {body}
          </motion.div>
        ) : (
          body
        )}
      </div>

      {toast.dismissible && <CloseButton label={closeLabel} onClick={() => onDismiss(toast.id)} />}
    </motion.div>
  );
}

/* ─── Avisos persistentes (capa propia, debajo de la pila) ───────────────
   No se auto-cierran (duration: 0): viven en notificationStore y se dibujan
   aquí con la misma tarjeta, pero con el borde en reposo (sin mecha).
   `read` atenúa lo ya leído. */
function NotificationItem({ n }: { n: AppNotification }) {
  const lang = useContext(LanguageContext);
  const tone = toneOf(n.tone ?? "info");
  const meta = typeMeta(tone);
  const I = meta.icon;
  const reduceMotion = useReducedMotion();
  const dismissLabel = lang?.t?.("dismissNotification") || "Dismiss notification";

  return (
    <motion.div
      layout
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97, filter: "blur(6px)" }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.97, transition: { duration: 0.16, ease: EASE_IN } }}
      transition={{ type: "spring", stiffness: 420, damping: 30, mass: 0.9 }}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-tt-tone={tone}
      className={`tt-card${n.read ? " is-read" : ""}`}
    >
      <span className="tt-grain" aria-hidden="true" />
      <Rim />

      <Gem>
        <I
          className={`tt-glyph h-[18px] w-[18px]${meta.spin ? " animate-spin motion-reduce:animate-none" : ""}`}
          strokeWidth={meta.stroke}
        />
      </Gem>

      <div className="tt-body">
        <p className="tt-title">{n.title}</p>
        {n.description && <div className="tt-desc">{n.description}</div>}
        {n.action && (
          <div className="tt-actions">
            <button type="button" onClick={() => n.action?.onClick()} className="tt-action">
              {n.action.label}
            </button>
          </div>
        )}
      </div>

      {!n.read && <span className="tt-unread" aria-hidden="true" />}

      <CloseButton label={dismissLabel} onClick={() => dismissNotification(n.id)} />
    </motion.div>
  );
}

/* ─── Contenedor ─────────────────────────────────────────────────────── */
export function Toaster({ position = "top-right" }: { position?: string } = {}) {
  const toasts = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const notifications = useSyncExternalStore(subscribeNotifications, getNotifications, getNotifications);
  const cfg: PositionCfg =
    (TOAST_POSITIONS as Record<string, PositionCfg>)[position] || TOAST_POSITIONS["top-right"];
  if (typeof document === "undefined") return null;
  const toastLayer = (
    <AnimatePresence initial={false}>
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto w-full max-w-[420px] sm:w-auto">
          <ToastItem toast={t} onDismiss={removeToast} from={cfg.from} />
        </div>
      ))}
    </AnimatePresence>
  );
  // La pila definitiva: los avisos persistentes SIEMPRE debajo de los toasts
  // (en columnas invertidas eso significa invertir el orden del DOM).
  const notificationLayer = notifications.length ? (
    <AnimatePresence initial={false}>
      {notifications.map((n) => (
        <div key={n.id} className="pointer-events-auto w-full max-w-[420px] sm:w-auto">
          <NotificationItem n={n} />
        </div>
      ))}
    </AnimatePresence>
  ) : null;
  return createPortal(
    <div
      aria-live="polite"
      aria-atomic="false"
      style={{ zIndex: "var(--z-toast, 100)" }}
      className={`pointer-events-none fixed inset-x-0 flex gap-3 px-4 py-4 sm:px-6 ${cfg.axis} ${cfg.box}`}
    >
      {cfg.axis === "flex-col-reverse" ? (
        <>
          {notificationLayer}
          {toastLayer}
        </>
      ) : (
        <>
          {toastLayer}
          {notificationLayer}
        </>
      )}
    </div>,
    document.body
  );
}

/* ─── API ────────────────────────────────────────────────────────────── */
/** Hook: devuelve la misma API (usa el contexto si existe). */
export function useToast() {
  const ctx = useContext(ToastContext);
  return ctx || API_METHODS;
}

/** API imperativa — sustituto directo de `import { toast } from "sonner"`. */
export { default, toast } from "../../feedback/toastStore";

/* Contexto opcional: se mantiene por compatibilidad con <ToastProvider/>. */
export function ToastProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    registerApiRef(API_METHODS);
    return () => registerApiRef(null);
  }, []);
  return <ToastContext.Provider value={API_METHODS}>{children}</ToastContext.Provider>;
}

export { Toaster as SonnerToaster, typeMeta as toastTypeMeta };
