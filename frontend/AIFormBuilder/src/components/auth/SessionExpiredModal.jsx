import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, LogIn } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { normalizeAccessDoorUrl } from "../../lib/accessDoor.js";

const TICKS = 48;

/**
 * Modal de sesión cerrada · «Sello de sesión».
 *
 * Un anillo de 48 marcas se apaga en secuencia, el candado se cierra con
 * rebote y un pulso sella el momento. Es el único movimiento del modal; el
 * resto es cristal quieto. Los estilos viven en index.css (prefijo `sx-`) y
 * todo el color sale de `--color-brand-*`, así que sigue al acento en vivo.
 *
 * Props (sin cambios respecto a la versión anterior):
 *   open       - si el modal está visible
 *   onClose    - se llama al cerrar (cierra el modal, no cierra sesión)
 *   onSignIn   - se llama al pulsar "Iniciar sesión de nuevo" (navega al login)
 *   reason     - "idle" | "absolute" | "manual"
 */
export function SessionExpiredModal({ open, onClose, onSignIn, reason = "idle", isManagerDoor = false }) {
  const { t, language } = useLanguage();
  const isSpanish = language === "es";
  const [accessUrl, setAccessUrl] = useState("");
  const [accessUrlError, setAccessUrlError] = useState("");

  const uid = useId();
  const cardRef = useRef(null);
  const primaryRef = useRef(null);
  const onCloseRef = useRef(onClose);

  // Hora a la que se mostró el aviso (se fija al abrir).
  const closedAt = useMemo(() => (open ? new Date() : null), [open]);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const handleSignIn = useCallback(() => {
    onSignIn?.();
  }, [onSignIn]);

  const handleAccessDoor = useCallback(() => {
    const path = normalizeAccessDoorUrl(accessUrl, window.location.origin);
    if (!path) {
      setAccessUrlError(t("sessionExpiredAccessUrlInvalid"));
      return;
    }
    setAccessUrlError("");
    window.location.assign(path);
  }, [accessUrl, t]);

  const handleClose = useCallback(() => {
    onClose?.();
  }, [onClose]);

  // Foco de luz que sigue al puntero (--mx / --my los lee el CSS).
  const handlePointerMove = useCallback((e) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }, []);

  // Accesibilidad: foco inicial en la acción principal, trampa de foco,
  // Escape para cerrar, bloqueo de scroll y devolución del foco al cerrar.
  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    primaryRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== "Tab") return;
      const focusables = cardRef.current?.querySelectorAll("button:not(:disabled), input:not(:disabled)");
      if (!focusables?.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  // Textos dinámicos según el motivo
  const titleMap = {
    idle: t("sessionExpiredTitle"),
    absolute: isSpanish ? "Tu sesión ha alcanzado su tiempo máximo" : "Your session has reached its maximum time",
    manual: isSpanish ? "Sesión cerrada" : "Session closed",
  };

  const descMap = {
    idle: t("sessionExpiredDescription"),
    absolute: isSpanish
      ? "Has superado el tiempo máximo de sesión. Por tu seguridad, se ha cerrado."
      : "You have exceeded the maximum session time. For your security, it has been closed.",
    manual: isSpanish ? "Tu sesión ha sido cerrada." : "Your session has been closed.",
  };

  const stateMap = {
    idle: t("sessionExpiredEyebrow"),
    absolute: isSpanish ? "Tiempo máximo agotado" : "Maximum time reached",
    manual: isSpanish ? "Sesión cerrada" : "Session closed",
  };

  if (!open || typeof document === "undefined") return null;

  const key = reason in titleMap ? reason : "idle";
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const time = closedAt
    ? closedAt.toLocaleTimeString(isSpanish ? "es" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
    : "";

  return createPortal(
    <div
      className="sx-root"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <div className="sx-scrim" aria-hidden="true" />

      <div ref={cardRef} className="sx-card" onPointerMove={handlePointerMove}>
        {/* Escenario: siempre oscuro, para que las marcas brillen en claro y oscuro */}
        <div className="sx-stage">
          <div className="sx-hud">
            <span className="sx-chip">{stateMap[key]}</span>
            <time className="sx-time" dateTime={closedAt?.toISOString()}>
              {time}
            </time>
          </div>

          <div className="sx-seal" aria-hidden="true">
            <span className="sx-halo" />
            <svg viewBox="0 0 160 160" fill="none">
              <circle className="sx-orbit" cx="80" cy="80" r="54" />
              {Array.from({ length: TICKS }, (_, i) => (
                <line
                  key={i}
                  className="sx-tick"
                  x1="80"
                  y1="5"
                  x2="80"
                  y2={i % 4 === 0 ? 20 : 14}
                  transform={`rotate(${i * (360 / TICKS)} 80 80)`}
                  style={{ "--i": i }}
                />
              ))}
            </svg>
            <span className="sx-sweep" />
            <span className="sx-pulse" />
            <span className="sx-core">
              <svg className="sx-lock" viewBox="0 0 48 48" width="30" height="30" fill="none">
                <path className="sx-shackle" d="M16 22v-6a8 8 0 0 1 16 0v6" />
                <rect className="sx-lock-body" x="11" y="22" width="26" height="19" rx="6" />
                <circle className="sx-lock-key" cx="24" cy="30" r="2.4" />
                <path className="sx-lock-slot" d="M24 32.4v3.4" />
              </svg>
            </span>
          </div>
        </div>

        <div className="sx-body">
          <h2 id={titleId} className="sx-title">
            {titleMap[key]}
          </h2>
          <p id={descId} className="sx-desc">
            {descMap[key]}
          </p>

          <div className="sx-actions">
            {isManagerDoor ? (
              <form
                className="sx-door-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleAccessDoor();
                }}
              >
                <label className="sx-door-label" htmlFor={`${uid}-access-url`}>
                  {t("sessionExpiredAccessUrlLabel")}
                </label>
                <div className="sx-door-field">
                  <input
                    ref={primaryRef}
                    id={`${uid}-access-url`}
                    type="text"
                    value={accessUrl}
                    onChange={(event) => {
                      setAccessUrl(event.target.value);
                      if (accessUrlError) setAccessUrlError("");
                    }}
                    placeholder={t("sessionExpiredAccessUrlPlaceholder")}
                    aria-invalid={Boolean(accessUrlError)}
                    aria-describedby={`${uid}-door-hint${accessUrlError ? ` ${uid}-door-error` : ""}`}
                    autoComplete="url"
                    spellCheck="false"
                  />
                  <button type="submit" className="sx-door-go" aria-label={t("sessionExpiredAccessUrlGo")}>
                    <span>{t("sessionExpiredAccessUrlGo")}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {accessUrlError ? (
                  <p id={`${uid}-door-error`} className="sx-door-error" role="alert">
                    {accessUrlError}
                  </p>
                ) : (
                  <p id={`${uid}-door-hint`} className="sx-door-hint">
                    {t("sessionExpiredAccessUrlHint")}
                  </p>
                )}
              </form>
            ) : (
              <button
                ref={primaryRef}
                type="button"
                onClick={handleSignIn}
                className="btn-primary btn-relief btn-hi btn-press btn-focus group/btn inline-flex w-full items-center justify-center gap-2 rounded-[14px] border px-5 py-3.5 text-sm font-semibold"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {t("sessionExpiredSignIn")}
              </button>
            )}

            <button
              type="button"
              onClick={handleClose}
              className="btn-ghost btn-hi btn-press btn-focus inline-flex w-full items-center justify-center gap-2 rounded-[14px] border px-5 py-3 text-sm font-medium"
            >
              {isSpanish ? "Cerrar" : "Close"}
              <span className="kbd" aria-hidden="true">
                Esc
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default SessionExpiredModal;
