import { useCallback } from "react";
import { LogIn, ShieldAlert, Clock, ArrowRight } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useRoleT } from "../../lib/roleI18n.js";
import { cn } from "../../lib/utils.js";

/**
 * Modal premium que se muestra cuando la sesión se cierra por inactividad
 * o por tiempo máximo absoluto. Diseño de cristal (glassmorphism) con
 * halo de marca, micro-animaciones y botón de acceso directo al login.
 *
 * Props:
 *   open       - si el modal está visible
 *   onClose    - se llama al cerrar (cierra el modal, no cierra sesión)
 *   onSignIn   - se llama al pulsar "Iniciar sesión de nuevo" (navega al login)
 *   reason     - "idle" | "absolute" | "manual"
 */
export function SessionExpiredModal({ open, onClose, onSignIn, reason = "idle" }) {
  const { t, language } = useLanguage();
  const rt = useRoleT();

  const isSpanish = language === "es";

  const handleSignIn = useCallback(() => {
    onSignIn?.();
  }, [onSignIn]);

  const handleClose = useCallback(() => {
    onClose?.();
  }, [onClose]);

  // Títulos dinámicos según el motivo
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

  const eyebrowMap = {
    idle: t("sessionExpiredEyebrow"),
    absolute: isSpanish ? "Tiempo máximo agotado" : "Maximum time reached",
    manual: isSpanish ? "Sesión cerrada" : "Session closed",
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={titleMap[reason]}
    >
      {/* Fondo de cristal con halo */}
      <div className="absolute inset-0 backdrop-blur-[8px] bg-black/40 dark:bg-black/60 animate-fade-in" />

      {/* Tarjeta premium */}
      <div
        className={cn(
          "relative w-full max-w-md mx-4 rounded-[1.5rem] border border-brand-500/30 bg-white/85 dark:bg-slate-900/80 px-6 py-8 shadow-[0_0_80px_rgba(0,150,255,0.15)] dark:shadow-[0_0_80px_rgba(0,150,255,0.25)] animate-fade-in-up",
          "transition-all duration-300"
        )}
      >
        {/* Medallón superior con icono */}
        <div className="flex items-center justify-center mb-6">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50/60 dark:bg-brand-950/40 border border-brand-500/40 shadow-lg shadow-brand-500/30 dark:shadow-brand-400/20">
            <ShieldAlert className="h-8 w-8 text-brand-600 dark:text-brand-400" />
          </div>
        </div>

        {/* Etiqueta superior (ceja) */}
        <p className="text-[11px] font-semibold tracking-wider text-brand-600 dark:text-brand-400 mb-1 uppercase">
          {eyebrowMap[reason]}
        </p>

        {/* Título */}
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2 tracking-tight">
          {titleMap[reason]}
        </h2>

        {/* Descripción */}
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-8 leading-relaxed">
          {descMap[reason]}
        </p>

        {/* Divider sutil */}
        <div className="h-[1px] w-full bg-slate-200 dark:bg-slate-800 mb-8" />

        {/* Pie con botón */}
        <div className="flex flex-col gap-3">
          <button
            onClick={handleSignIn}
            className={cn(
              "flex items-center justify-center gap-2 w-full rounded-xl bg-brand-500 text-white px-6 py-3.5 text-sm font-semibold shadow-lg shadow-brand-500/40 hover:bg-brand-600 hover:shadow-brand-500/60 dark:hover:bg-brand-400 transition-all duration-200 active:scale-95",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2"
            )}
          >
            <ArrowRight className="h-4 w-4" /> {t("sessionExpiredSignIn")}
          </button>

          <button
            onClick={handleClose}
            className={cn(
              "flex items-center justify-center w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent text-slate-600 dark:text-slate-400 px-6 py-3 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors duration-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2"
            )}
          >
            {isSpanish ? "Cerrar" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default SessionExpiredModal;
