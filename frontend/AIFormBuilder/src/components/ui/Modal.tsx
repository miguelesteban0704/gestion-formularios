import { useId, useRef, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X, ShieldAlert, Check, Trash2, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { type Tone } from "./state-morph";
import { useFocusTrap, useBodyScrollLock, useEscapeKey } from "../../hooks/useOverlay";
import { dialogSize, type DialogSize } from "../../feedback/variants";
import "./crystal.css"; // solo para orbes `cr-orb` heredados que aún pasen otros modales

/* ═══════════════════════════════════════════════════════════════════════
   Modal · «Cristal tintado» (el mismo lenguaje que AlertDialog.tsx).
   Estilos en index.css (prefijo `md-`). Cada diálogo es una tarjeta de cristal
   teñida por un tono: la marca por omisión, o el semántico que pida `aura`
   (`--color-success|danger|warning|info`, con su capa `-ink` para texto y
   glifo). No hay ningún color escrito aquí.
   ═══════════════════════════════════════════════════════════════════════ */

// Capas: el shell lee el token central, nunca un numero suelto.
export const MODAL_Z = "var(--z-modal, 60)";
export const BACKDROP_Z = "var(--z-modal-backdrop, 50)";

const EASE = [0.16, 1, 0.3, 1] as const;

export interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: DialogSize;
  variant?: "default" | "danger" | "form";
  closeOnOverlay?: boolean;
  closeOnEsc?: boolean;
  // Legado: aceptado y NO usado (el focus trap entra al primer foco, no a un selector).
  initialFocus?: string;
  ariaBusy?: boolean;
  orb?: ReactNode; // <Medal …/> (o un `cr-orb` heredado) → cabecera centrada con medallón
  // Tono del diálogo (luz, filo, botón de cierre y pie). Por omisión, la marca.
  // Quien quiera otro tono —peligro, éxito, aviso— lo pide aquí.
  aura?: string;
  // Padding superior del header del diálogo.
  headerPt?: string;
}

/* Del `aura` (un valor CSS) al tono del sistema. Los semánticos y la marca se
   resuelven por `data-md-tone` en el CSS (base + capa `-ink`, AA en claro y
   oscuro); cualquier otro color se aplica en línea con una tinta derivada. */
function resolveTone(aura: string): { key?: string; style?: CSSProperties } {
  const semantic = /^var\(--color-(success|danger|warning|info)\)$/.exec(aura.trim());
  if (semantic) return { key: semantic[1] };
  if (aura.trim() === "var(--color-brand-500)") return { key: "brand" };
  return {
    style: {
      "--md-tone": aura,
      "--md-ink": `color-mix(in srgb, ${aura} 72%, var(--fg))`,
    } as CSSProperties,
  };
}

/* ─── Medallón: anillo y símbolo que se DIBUJAN al entrar ─────────────── */
export type MedalTone = "info" | "success" | "error" | "warning" | "loading";

function Glyph({ tone }: { tone: MedalTone }) {
  switch (tone) {
    case "success":
      return <path className="md-sym" d="M25 37.5l7.5 7.5L47.5 28" pathLength={1} />;
    case "error":
      return (
        <>
          <path className="md-sym" d="M28 28l16 16" pathLength={1} />
          <path className="md-sym md-sym--2" d="M44 28L28 44" pathLength={1} />
        </>
      );
    case "warning":
      return (
        <>
          <path className="md-sym" d="M36 24.5v14" pathLength={1} />
          <circle className="md-dot" cx="36" cy="46.5" r="1.9" />
        </>
      );
    case "loading":
      return null;
    default:
      return (
        <>
          <circle className="md-dot md-dot--first" cx="36" cy="26" r="1.9" />
          <path className="md-sym" d="M36 33v14" pathLength={1} />
        </>
      );
  }
}

interface MedalProps {
  tone?: MedalTone;
  /* Icono propio (confirmaciones): se centra sobre el anillo en vez del glifo. */
  icon?: ComponentType<{ className?: string; strokeWidth?: number }>;
}

export function Medal({ tone = "info", icon: Icon }: MedalProps) {
  const spinning = tone === "loading";
  return (
    <div className="md-medal" aria-hidden="true">
      <span className="md-halo" />
      <span className="md-disc" />
      <svg viewBox="0 0 72 72" fill="none">
        <circle className="md-track" cx="36" cy="36" r="32" />
        <circle className={cn("md-ring", spinning && "md-ring--spin")} cx="36" cy="36" r="32" pathLength={1} />
        {Icon ? null : <Glyph tone={tone} />}
      </svg>
      {Icon ? (
        <span className="md-medal-icon">
          <Icon className="h-7 w-7" strokeWidth={2.2} />
        </span>
      ) : null}
    </div>
  );
}

// Botones: las mismas utilidades del sistema que AlertDialog; el tono se aplica en `md-btn--tone`.
const BTN =
  "md-btn btn-subtle btn-relief btn-press btn-focus inline-flex items-center justify-center gap-2 rounded-[14px] border px-5 py-3 text-sm font-semibold";
const BTN_NEUTRAL = `${BTN} md-btn--neutral min-w-[96px]`;
const BTN_TONE = `${BTN} md-btn--tone btn-hi min-w-[108px]`;

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  variant = "default", // default | danger | form
  closeOnOverlay = true,
  closeOnEsc = true,
  ariaBusy,
  orb,
  aura,
  headerPt,
}: ModalProps) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const reduce = useReducedMotion();
  const isDanger = variant === "danger";
  const sizeClass = dialogSize({ size: size ?? "md" });
  /* El aura se pide con `aura` (no sale del orbe) y por omisión es el TOKEN de
     marca, no un hex: así el modal sigue el acento que haya elegido la persona.
     Peligro sigue siendo semántico. */
  const tone = resolveTone(aura || (isDanger ? "var(--color-danger)" : "var(--color-brand-500)"));

  useFocusTrap(ref, open, { autoFocus: true });
  useBodyScrollLock(open);
  useEscapeKey(open, () => onClose?.(), closeOnEsc);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="md-root" data-md-tone={tone.key} style={{ zIndex: BACKDROP_Z, ...tone.style }}>
          {/* velo: el desenfoque y el tinte viven en CSS; aquí solo el fundido */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.26, ease: EASE }}
            className="md-scrim"
            onClick={() => closeOnOverlay && onClose?.()}
            aria-hidden="true"
          />

          {/* tarjeta — misma entrada que la alerta: sube y escala, nunca un slide genérico */}
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descId : undefined}
            aria-busy={ariaBusy || undefined}
            tabIndex={-1}
            data-variant={variant}
            initial={{ opacity: 0, y: reduce ? 0 : 18, scale: reduce ? 1 : 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: reduce ? 0 : -10,
              scale: reduce ? 1 : 0.97,
              transition: { duration: 0.16, ease: "easeOut" },
            }}
            transition={{ duration: 0.44, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            className={cn("md-card focus:outline-none", sizeClass)}
            style={{ zIndex: MODAL_Z }}
          >
            <span className="md-grain" aria-hidden="true" />

            {/* header */}
            {(title || isDanger || onClose || orb) && (
              <div className={cn("relative px-6", headerPt ?? (orb ? "pt-8" : "pt-6"), isDanger && !orb && "pb-3")}>
                {orb ? (
                  <div className="flex flex-col items-center text-center">
                    <span className="md-orb-slot">{orb}</span>
                    <h2 id={titleId} className="md-title">
                      {title}
                    </h2>
                    {description && (
                      <p id={descId} className="md-desc md-desc--center">
                        {description}
                      </p>
                    )}
                    {onClose && (
                      <button type="button" onClick={onClose} aria-label={t("close")} className="md-close absolute right-5 top-5">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-start gap-4">
                    {isDanger && (
                      <span className="md-badge" aria-hidden="true">
                        <ShieldAlert className="h-5 w-5" strokeWidth={2} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      {title && (
                        <h2 id={titleId} className="md-title md-title--start">
                          {title}
                        </h2>
                      )}
                      {description && (
                        <p id={descId} className="md-desc">
                          {description}
                        </p>
                      )}
                    </div>
                    {onClose && (
                      <button type="button" onClick={onClose} aria-label={t("close")} className="md-close shrink-0">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* body */}
            <div className="md-body min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 scrollbar-thin">{children}</div>

            {/* footer — solo si se pasa, mantiene la jerarquía */}
            {footer && (
              <div
                className={cn(
                  "md-foot flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6 sm:py-4",
                  orb ? "justify-center" : "justify-end"
                )}
              >
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

// ——— Convenience wrappers with intentional hierarchy ———

export interface ConfirmModalProps {
  open: boolean;
  onClose?: () => void;
  onConfirm?: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  confirmText?: ReactNode;
  cancelText?: ReactNode;
  danger?: boolean;
  loading?: boolean;
  icon?: ComponentType<{ className?: string; strokeWidth?: number; absoluteStrokeWidth?: boolean }>;
}

// Confirmación: medallón con el icono sobre el anillo que se dibuja y botones de cristal teñido.
// `loading` bloquea el reenvío (nada de requests duplicados) y muestra el spinner.
// El glifo del botón destructivo es el MISMO que el del medallón: basura por
// omisión (o el icono propio de la acción, p. ej. RefreshCw al regenerar), nunca
// el triángulo de aviso — ese aviso ya lo da el tono rojo del diálogo entero.
export function ConfirmModal({ open, onClose, onConfirm, title, description, confirmText, cancelText, danger = false, loading = false, icon: CustomIcon }: ConfirmModalProps) {
  const { t } = useLanguage();
  const Icon = CustomIcon || (danger ? Trash2 : Check);
  const ButtonIcon = danger ? Icon : null;
  /* El diálogo entero dice lo mismo que el botón: rojo lo que borra, verde lo
     que confirma. Es semántico, así que el aura se pide en vez de heredarse. */
  const aura = danger ? "var(--color-danger)" : "var(--color-success)";
  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      title={title}
      description={description}
      size="sm"
      variant={danger ? "danger" : "default"}
      orb={<Medal icon={Icon} />}
      aura={aura}
      closeOnOverlay={!loading}
      closeOnEsc={!loading}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={loading} className={BTN_NEUTRAL}>
            {cancelText || t("cancel")}
          </button>
          <button type="button" onClick={onConfirm} disabled={loading} aria-busy={loading || undefined} className={BTN_TONE}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> {t("loading")}
              </>
            ) : (
              <>
                {ButtonIcon && (
                  <span className="md-btn-glyph" aria-hidden="true">
                    <ButtonIcon className="h-4 w-4" strokeWidth={2} absoluteStrokeWidth />
                  </span>
                )}
                {confirmText || t("confirm")}
              </>
            )}
          </button>
        </>
      }
    >
      <span className="sr-only">{description}</span>
    </Modal>
  );
}

// Destructive is an explicit alias — communicates risk with controlled red, not screaming
export function DestructiveModal(props: ConfirmModalProps) {
  return <ConfirmModal {...props} danger />;
}

export type FormModalProps = Omit<ModalProps, "variant">;

// Form modal — same shell but expects children to be a form; footer is sticky and neutral
export function FormModal({ open, onClose, title, description, children, footer, size = "lg", ...rest }: FormModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size={size} variant="form" footer={footer} {...rest}>
      {children}
    </Modal>
  );
}

/* ————————————————————————————————————————————————————————————————
   Modales de estado — un mismo lenguaje para informar de un resultado
   (info · success · error · warning) y para una operación en curso.
   Patrón de uso: se muestran cuando la decisión bloquea; el feedback
   rutinario debe ser un toast, no un modal.
   ———————————————————————————————————————————————————————————————— */

const TONE_AURA: Record<Tone, string> = {
  info: "var(--color-info)",
  success: "var(--color-success)",
  error: "var(--color-danger)",
  warning: "var(--color-warning)",
  loading: "var(--color-info)",
};

export interface StatusModalProps {
  open: boolean;
  onClose?: () => void;
  tone?: Tone;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  actionText?: ReactNode;
  onAction?: () => void;
  size?: DialogSize;
  // Padding superior del header, para alejar el contenido del borde superior
  // del modal sin afectar a los demás StatusModal.
  headerPt?: string;
}

export function StatusModal({
  open,
  onClose,
  tone = "info",
  title,
  description,
  children,
  actionText,
  onAction,
  size = "sm",
  headerPt,
}: StatusModalProps) {
  const { t } = useLanguage();
  const aura = TONE_AURA[tone] || TONE_AURA.info;
  const blocking = tone === "loading";
  return (
    <Modal
      open={open}
      onClose={blocking ? undefined : onClose}
      title={title}
      description={description}
      size={size}
      orb={<Medal tone={tone as MedalTone} />}
      headerPt={headerPt}
      /* El tono ES el significado del diálogo (info · éxito · error · aviso), así
         que el aura se declara. El resto de modales no lo pasan y siguen a la
         marca. */
      aura={aura}
      variant={tone === "error" ? "danger" : "default"}
      closeOnOverlay={!blocking}
      closeOnEsc={!blocking}
      ariaBusy={blocking || undefined}
      footer={
        blocking ? null : (
          <>
            {onClose && (
              <button type="button" onClick={onClose} className={BTN_NEUTRAL}>
                {t("close")}
              </button>
            )}
            {onAction && (
              <button type="button" onClick={onAction} className={BTN_TONE}>
                {actionText || t("confirm")}
              </button>
            )}
          </>
        )
      }
    >
      {children}
    </Modal>
  );
}

export const InfoModal = (p: StatusModalProps) => <StatusModal {...p} tone="info" />;
export const SuccessModal = (p: StatusModalProps) => <StatusModal {...p} tone="success" />;
export const ErrorModal = (p: StatusModalProps) => <StatusModal {...p} tone="error" />;
export const WarningModal = (p: StatusModalProps) => <StatusModal {...p} tone="warning" />;
export const LoadingModal = (p: StatusModalProps) => <StatusModal {...p} tone="loading" />;

export const ConfirmDialog = ConfirmModal; // alias del spec (API idéntica)
