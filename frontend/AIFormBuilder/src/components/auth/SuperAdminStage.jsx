import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Fingerprint, Lock, ShieldCheck, Timer } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { Logo } from "../Logo.jsx";
import { LanguageSwitcher } from "../ui/LanguageSwitcher.jsx";
import { ThemeToggle } from "../ui/ThemeToggle.jsx";
import { PasswordToggle } from "../ui/PasswordToggle.jsx";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { ROLE_I18N_KEY } from "../../lib/roles.js";

const ITEM = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } },
};

/**
 * Escenario premium del portal oculto del super admin: «pase de acceso».
 *
 * Un solo objeto de cristal con dos paneles (estilos en index.css, clases `sa-*`):
 *  - `sa-keycard`: panel oscuro con núcleo orbital animado (logo + anillos +
 *    radar), registro de seguridad y la credencial del rol.
 *  - `sa-pane`: panel de cristal con título, subtítulo y el formulario
 *    (`children`), el esqueleto de verificación y el pie.
 * Sobre el escenario: aurora, retícula y viñeta; el conjunto tiene un aro
 * luminoso y un foco de luz que sigue al cursor (`--sa-mx`/`--sa-my`).
 *
 * Componente propio para no tocar AuthCard, que comparten /a/:slug y /login.
 * Contrato de props intacto: eyebrow, title, subtitle, role, children, footer,
 * verifying.
 */
export function SuperAdminStage({ eyebrow, title, subtitle, role, children, footer, verifying = false }) {
  const reduce = useReducedMotion();
  const { language, t } = useLanguage();
  const shellRef = useRef(null);
  const imageFileName = language === "es"
    ? "super_administrador.png"
    : "super_administrador(English).png";

  const roleKey = ROLE_I18N_KEY[role] || "roleAccount";
  const roleLabel = t(roleKey);

  const checks = [
    { key: "verified", Icon: ShieldCheck, label: t("authVerifiedPortal") },
    { key: "tls", Icon: Lock, label: t("authTlsEncryption") },
    { key: "expiry", Icon: Timer, label: t("authSessionExpiry") },
  ];

  // El foco de luz se mueve escribiendo variables CSS directamente en el nodo:
  // no provoca renders de React. Con movimiento reducido no se engancha.
  const handlePointerMove = (event) => {
    if (reduce) return;
    const el = shellRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--sa-mx", `${event.clientX - rect.left}px`);
    el.style.setProperty("--sa-my", `${event.clientY - rect.top}px`);
  };

  return (
    <div className="sa-stage bg-app">
      <div
        className="sa-backdrop"
        style={{ "--sa-backdrop": `url("/${imageFileName}")` }}
        aria-hidden="true"
      />
      <div className="sa-aurora" aria-hidden="true">
        <span className="sa-blob sa-blob--a" />
        <span className="sa-blob sa-blob--b" />
        <span className="sa-blob sa-blob--c" />
      </div>
      <div className="sa-grid" aria-hidden="true" />
      <div className="sa-vignette" aria-hidden="true" />
      <div className="absolute right-5 top-5 z-20 flex items-center gap-2">
        <ThemeToggle />
        <LanguageSwitcher />
      </div>

      <div className="relative z-10 flex w-full justify-center">
        <motion.div
          ref={shellRef}
          onPointerMove={handlePointerMove}
          initial={reduce ? false : { opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="sa-shell"
        >
          {/* ── Panel oscuro: credencial ── */}
          <aside className="sa-keycard">
            <div className="sa-core" aria-hidden="true">
              <span className="sa-ring sa-ring--1" />
              <span className="sa-ring sa-ring--2" />
              <span className="sa-ring sa-ring--3" />
              <span className="sa-ring sa-ring--4" />
              <span className="sa-orb">
                <Logo showText={false} size={28} tone="dark" tint />
              </span>
            </div>

            <ul className="sa-ledger sa-ledger--wide" aria-label={language === "es" ? "Garantías de seguridad" : "Security guarantees"}>
              {checks.map(({ key, Icon, label }, index) => (
                <li key={key} style={{ "--i": index }}>
                  <span className="sa-ledger-icon" aria-hidden="true">
                    <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                  </span>
                  <span>{label}</span>
                  <Check className="sa-ledger-tick" strokeWidth={2.5} aria-hidden="true" />
                </li>
              ))}
            </ul>

            {role && (
              <div className="sa-id">
                <div className="min-w-0">
                  <p className="sa-id-label">{t("roleLabel")}</p>
                  <p className="sa-id-value">{roleLabel}</p>
                </div>
                <Fingerprint className="sa-id-icon" strokeWidth={1.5} aria-hidden="true" />
              </div>
            )}
          </aside>

          {/* ── Panel de cristal: título y formulario ── */}
          <motion.div
            className="sa-pane"
            initial={reduce ? false : "hidden"}
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.12 } } }}
          >
            <motion.div variants={ITEM}>
              {eyebrow && <p className="sa-eyebrow">{eyebrow}</p>}
              <h1 className="sa-title" style={{ fontFamily: "var(--font-display)" }}>
                {title}
              </h1>
              {subtitle && <p className="sa-sub">{subtitle}</p>}
            </motion.div>

            {/* Mismas garantías, en compacto, cuando el panel oscuro se reduce. */}
            <motion.div variants={ITEM} className="sa-chips">
              {checks.map(({ key, Icon, label }) => (
                <span key={key} className="sa-chip">
                  <Icon className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                  {label}
                </span>
              ))}
            </motion.div>

            <motion.div variants={ITEM} className="sa-form">
              {verifying ? (
                <div className="space-y-3" role="status" aria-live="polite" aria-busy="true">
                  <div className="sa-skel h-[46px] w-full" />
                  <div className="sa-skel h-[46px] w-full" />
                  <div className="sa-skel h-[44px] w-full rounded-[20px]" />
                  <p className="pt-1 text-center text-xs text-muted">
                    {t("accessVerifying")}
                  </p>
                </div>
              ) : (
                children
              )}
            </motion.div>

            {footer && (
              <motion.div variants={ITEM} className="sa-footer">
                {footer}
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}

/* ── Validación de campos vacíos ─────────────────────────────────────────── */

// Usuario/correo: el espacio en blanco cuenta como vacío. Contraseña: solo si no hay caracteres.
const isBlank = (value, isPassword) =>
  isPassword ? String(value ?? "").length === 0 : String(value ?? "").trim().length === 0;

const isBlankInput = (el) => isBlank(el.value, el.dataset.saKind === "password");

// Sacudida breve cuando se intenta enviar con campos vacíos (Web Animations API: sin estado extra).
function shakeElement(el) {
  if (!el || typeof el.animate !== "function") return;
  el.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-6px)" },
      { transform: "translateX(5px)" },
      { transform: "translateX(-3px)" },
      { transform: "translateX(2px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 380, easing: "cubic-bezier(.36,.07,.19,.97)" }
  );
}

/** Insignia de estado: disco esmeralda con check que se dibuja, o disco rojo con «!». */
function StatusBadge({ state }) {
  return (
    <span className={`sa-status sa-status--${state}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <circle className="sa-st-disc" cx="12" cy="12" r="11" />
        {state === "valid" ? (
          <path className="sa-st-mark" d="M7.2 12.6l3.2 3.1 6.4-7" pathLength="1" />
        ) : (
          <>
            <path className="sa-st-mark" d="M12 6.8v6" pathLength="1" />
            <circle className="sa-st-dot" cx="12" cy="16.6" r="1.2" />
          </>
        )}
      </svg>
    </span>
  );
}

function AlertGlyph() {
  return (
    <svg
      className="sa-err-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7.6v5.1" />
      <path d="M12 16.3h.01" />
    </svg>
  );
}

/**
 * Campo propio del portal: cápsula de icono que se enciende con el foco,
 * toggle de contraseña y validación visual.
 *
 * Validación (por defecto `required`, desactivable con `required={false}`):
 *  - Vacío tras salir del campo o al intentar enviar → rojo + mensaje inline
 *    (`role="alert"`, `aria-invalid`, `aria-describedby`).
 *  - Con contenido → verde con check animado.
 *  - Al enviar el <form> con algún campo vacío se cancela el envío, se marcan
 *    todos los vacíos, se enfoca el primero y el `onSubmit` del padre no se ejecuta.
 * Las props `error` (p. ej. credenciales incorrectas del servidor) y `valid`
 * siguen mandando sobre la validación interna.
 *
 * No reutiliza AuthField para no tocar el aspecto de /a/:slug.
 */
export function SaField({
  label,
  icon: Icon,
  type = "text",
  error,
  valid,
  className,
  placeholder,
  required = true,
  requiredMessage,
  value,
  onChange,
  onBlur,
  ...props
}) {
  const { language, t } = useLanguage();
  const reduce = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [touched, setTouched] = useState(false);
  const [draft, setDraft] = useState(() => String(props.defaultValue ?? ""));
  const id = useId();
  const errId = `${id}-err`;
  const fieldRef = useRef(null);
  const inputRef = useRef(null);
  const isPassword = type === "password";
  const hasIcon = Boolean(Icon);

  // Controlado (value del padre) o no controlado (lo seguimos con `draft`).
  const current = value !== undefined ? String(value ?? "") : draft;
  const blank = isBlank(current, isPassword);

  const es = language === "es";
  const requiredText =
    requiredMessage ||
    (typeof label === "string" && label.trim()
      ? es
        ? `El campo «${label}» es obligatorio.`
        : `“${label}” is required.`
      : es
      ? "Este campo no puede estar vacío."
      : "This field can't be empty.");

  const message = error || (required && touched && blank ? requiredText : null);
  const state = message ? "invalid" : valid || (required && !blank) ? "valid" : "idle";

  // Intento de envío: marca los vacíos, enfoca el primero y frena el onSubmit del padre.
  useEffect(() => {
    const input = inputRef.current;
    const form = input?.form;
    if (!form || !required) return undefined;
    const guard = (event) => {
      if (!isBlankInput(input)) return;
      setTouched(true);
      event.preventDefault();
      event.stopPropagation();
      const firstBlank = [...form.querySelectorAll("[data-sa-required]")].find(isBlankInput);
      if (firstBlank === input) input.focus();
      if (!reduce) shakeElement(fieldRef.current);
    };
    form.addEventListener("submit", guard, true);
    return () => form.removeEventListener("submit", guard, true);
  }, [required, reduce]);

  const handleChange = (event) => {
    if (value === undefined) setDraft(event.target.value);
    onChange?.(event);
  };

  const handleBlur = (event) => {
    setTouched(true);
    onBlur?.(event);
  };

  // Placeholders por defecto según el tipo
  const defaultPlaceholder = isPassword
    ? "••••••••"
    : type === "email"
    ? t("accessExampleEmail")
    : t("accessWriteHere");

  return (
    <div className={cn("sa-group space-y-1.5", state !== "idle" && `sa-group--${state}`, className)}>
      <label htmlFor={id} className="sa-label">
        {label}
      </label>
      <span
        ref={fieldRef}
        className={cn(
          "sa-field relative block",
          isPassword && "sa-field--pw",
          state === "valid" && "sa-field--valid",
          state === "invalid" && "sa-field--invalid"
        )}
      >
        {hasIcon && (
          <span className="sa-field-icon" aria-hidden="true">
            <Icon className="h-4 w-4" strokeWidth={1.75} />
          </span>
        )}
        <input
          id={id}
          ref={inputRef}
          type={isPassword && visible ? "text" : type}
          {...props}
          value={value}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={placeholder || defaultPlaceholder}
          aria-required={required || undefined}
          aria-invalid={state === "invalid" ? true : undefined}
          aria-describedby={state === "invalid" ? errId : undefined}
          data-sa-kind={isPassword ? "password" : "text"}
          data-sa-required={required ? "true" : undefined}
          className={cn(
            "sa-input py-3",
            // El icono ocupa hasta 3.4rem (left .4rem + 2.5rem de ancho en
            // index.css): con pl-12 el placeholder quedaba a ~2px de la
            // cápsula. 3.75rem deja ~14px de aire entre icono y texto.
            hasIcon ? "pl-[3.75rem]" : "pl-3.5",
            isPassword ? "pr-[4.75rem]" : "pr-11"
          )}
        />
        {state !== "idle" && <StatusBadge key={state} state={state} />}
        {isPassword && (
          <span className="absolute right-1.5 top-1/2 -translate-y-1/2">
            <PasswordToggle visible={visible} onToggle={() => setVisible((v) => !v)} />
          </span>
        )}
      </span>
      {state === "invalid" && (
        <p id={errId} role="alert" tabIndex={-1} className="sa-err">
          <AlertGlyph />
          <span>{message}</span>
        </p>
      )}
    </div>
  );
}
