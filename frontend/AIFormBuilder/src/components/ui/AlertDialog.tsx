import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  subscribe,
  getSnapshot,
  remove as removeAlert,
  type AlertEntry,
  type AlertType,
} from "../../feedback/alertStore";


/* ═══════════════════════════════════════════════════════════════════════
   Capa de presentación de alertas de diálogo · «Cristal tintado».
   Se suscribe a `alertStore` y pinta las alertas activas como una pila de
   tarjetas de cristal bajo un único velo: la más reciente arriba, las
   anteriores asomando detrás. Se monta una vez en `main.jsx` (como `<Toaster />`).

   Los estilos viven en index.css (prefijo `ad-`). El tono de cada alerta sale
   de la paleta semántica (`--color-success/danger/warning/info` y sus `-ink`),
   así que no hay ningún color escrito aquí.

   El store elimina cada alerta `duration + 280` ms después de crearla; ese
   margen es la animación de salida (EXIT_MS), así la tarjeta se va justo
   cuando la barra de tiempo se vacía.
   ═══════════════════════════════════════════════════════════════════════ */

const EXIT_MS = 240;

/* ─── Glifo: el símbolo de cada tono, que se dibuja al entrar ─────────── */
function Glyph({ type }: { type: AlertType }) {
  switch (type) {
    case "success":
      return <path className="ad-sym" d="M25 37.5l7.5 7.5L47.5 28" pathLength={1} />;
    case "error":
      return (
        <>
          <path className="ad-sym" d="M28 28l16 16" pathLength={1} />
          <path className="ad-sym ad-sym--2" d="M44 28L28 44" pathLength={1} />
        </>
      );
    case "warning":
      return (
        <>
          <path className="ad-sym" d="M36 24.5v14" pathLength={1} />
          <circle className="ad-dot" cx="36" cy="46.5" r="1.9" />
        </>
      );
    default:
      return (
        <>
          <circle className="ad-dot ad-dot--first" cx="36" cy="26" r="1.9" />
          <path className="ad-sym" d="M36 33v14" pathLength={1} />
        </>
      );
  }
}

interface AlertItemProps {
  alert: AlertEntry;
  depth: number;
  isTop: boolean;
  isLeaving: boolean;
  actionLabel: string;
  onRequestClose: (id: string) => void;
}

function AlertItem({ alert, depth, isTop, isLeaving, actionLabel, onRequestClose }: AlertItemProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const timed = alert.duration > 0;

  // Auto-cierre: la salida arranca justo cuando se vacía la barra de tiempo.
  useEffect(() => {
    if (!timed) return undefined;
    const timer = window.setTimeout(() => onRequestClose(alert.id), alert.duration);
    return () => window.clearTimeout(timer);
  }, [timed, alert.id, alert.duration, onRequestClose]);

  const style = { "--depth": depth, "--ad-dur": `${alert.duration}ms` } as CSSProperties;

  return (
    <div
      role={isTop ? "alertdialog" : undefined}
      aria-modal={isTop ? true : undefined}
      aria-hidden={isTop ? undefined : true}
      aria-labelledby={isTop && alert.title ? titleId : undefined}
      aria-describedby={isTop && alert.description ? descId : undefined}
      data-ad-tone={alert.type}
      data-top={isTop}
      className={`ad-card${isLeaving ? " is-leaving" : ""}`}
      style={style}
    >
      <span className="ad-grain" aria-hidden="true" />

      <div className="ad-medal" aria-hidden="true">
        <span className="ad-halo" />
        <span className="ad-disc" />
        <svg viewBox="0 0 72 72" fill="none">
          <circle className="ad-track" cx="36" cy="36" r="32" />
          <circle className="ad-ring" cx="36" cy="36" r="32" pathLength={1} />
          <Glyph type={alert.type} />
        </svg>
      </div>

      {alert.title ? (
        <h2 id={titleId} className="ad-title">
          {alert.title}
        </h2>
      ) : null}

      {alert.description ? (
        <div id={descId} className="ad-desc">
          {alert.description}
        </div>
      ) : null}

      <div className="ad-actions">
        <button
          type="button"
          data-ad-primary={isTop ? "true" : undefined}
          tabIndex={isTop ? 0 : -1}
          onClick={() => onRequestClose(alert.id)}
          className="ad-btn btn-subtle btn-relief btn-hi btn-press btn-focus inline-flex w-full items-center justify-center rounded-[14px] border px-5 py-3 text-sm font-semibold"
        >
          {actionLabel}
        </button>
      </div>

      {timed ? <span className="ad-progress" aria-hidden="true" /> : null}
    </div>
  );
}

export function AlertDialog() {
  const alerts = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  // Alertas en plena salida: siguen pintadas (para animar), pero ya no cuentan
  // como «activas», así que la siguiente de la pila sube sin esperar.
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(() => new Set());
  const leavingRef = useRef<Set<string>>(new Set());
  const rootRef = useRef<HTMLDivElement>(null);
  const topIdRef = useRef<string | null>(null);

  const requestClose = useCallback((id: string) => {
    if (leavingRef.current.has(id)) return;
    leavingRef.current.add(id);
    setLeaving(new Set(leavingRef.current));
    window.setTimeout(() => {
      removeAlert(id);
      leavingRef.current.delete(id);
      setLeaving(new Set(leavingRef.current));
    }, EXIT_MS);
  }, []);

  const active = alerts.filter((a) => !leaving.has(a.id));
  const top = active[active.length - 1];
  const topId = top?.id ?? null;
  const hasAlerts = alerts.length > 0;

  useEffect(() => {
    topIdRef.current = topId;
  });

  // Mientras haya alertas: sin scroll de fondo, Escape cierra la de arriba y
  // el foco se queda en su botón. Al terminar, el foco vuelve a donde estaba.
  useEffect(() => {
    if (!hasAlerts) return undefined;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && topIdRef.current) {
        e.stopPropagation(); // que no cierre también el modal que hay debajo
        requestClose(topIdRef.current);
      } else if (e.key === "Tab") {
        e.preventDefault();
        rootRef.current?.querySelector<HTMLButtonElement>('[data-ad-primary="true"]')?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [hasAlerts, requestClose]);

  // Cada vez que cambia la alerta de arriba, el foco va a su botón.
  useEffect(() => {
    if (!topId) return;
    rootRef.current
      ?.querySelector<HTMLButtonElement>('[data-ad-primary="true"]')
      ?.focus({ preventScroll: true });
  }, [topId]);

  if (!hasAlerts || typeof document === "undefined") return null;

  // Español salvo que el documento declare inglés. (Si AlertDialog queda dentro
  // del LanguageProvider se puede cambiar por `useLanguage()`.)
  const isEnglish = document.documentElement.lang.toLowerCase().startsWith("en");
  const actionLabel = isEnglish ? "Got it" : "Entendido";

  return createPortal(
    <div
      ref={rootRef}
      className="ad-root"
      data-ad-tone={top?.type ?? alerts[alerts.length - 1]?.type ?? "info"}
      data-closing={top ? undefined : "true"}
    >
      <div className="ad-scrim" aria-hidden="true" onClick={() => topId && requestClose(topId)} />

      <div className="ad-deck">
        {alerts.map((a) => {
          const activeIndex = active.indexOf(a);
          const isLeaving = activeIndex === -1;
          const depth = isLeaving ? 0 : active.length - 1 - activeIndex;
          return (
            <AlertItem
              key={a.id}
              alert={a}
              depth={Math.min(depth, 3)}
              isTop={a.id === topId}
              isLeaving={isLeaving}
              actionLabel={actionLabel}
              onRequestClose={requestClose}
            />
          );
        })}
      </div>
    </div>,
    document.body
  );
}

export type { AlertType };
export { subscribe as subscribeAlerts, getSnapshot as getAlertSnapshot, removeAlert };
