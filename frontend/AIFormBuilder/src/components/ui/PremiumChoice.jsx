/*
 * PremiumChoice — campos de elección super modernos y premium.
 *
 * Diseño "Creative Glass" para los 4 tipos de elección del formulario público
 * y el builder (Opción múltiple, Casillas, Sí/No, Clasificación):
 *
 *  • Cada opción es una tarjeta de cristal (glass card): fondo translúcido,
 *    borde fino, radio 2xl, backdrop-blur y anillo de marca al focar.
 *  • Hover: sube ligeramente, ilumina el borde de marca y eleva la sombra.
 *  • Seleccionado: gradiente de marca suave, punto/check de marca, sombra de
 *    color de marca y texto en el tono base de la marca.
 *  • Icono de acento a la izquierda dentro de un medallón de marca.
 *  • Despliegue de opciones con framer-motion (entrada escalonada, salida suave).
 *  • Estados: error (borde rojo), disabled (opacidad), required (asterisco).
 *  • Accesibilidad completa: role="radiogroup"/"group", aria-checked,
 *    roving tabindex (flechas), Enter/Space, foco visible, Tooltip del sistema.
 *  • Todo con tokens CSS (sin hex de marca a fuego): --color-brand-*, bg-surface,
 *    text-ink, border-line, etc. Respeta dark mode y reduced-motion.
 *
 * Soporte para "Otro" con campo de texto:
 *  • Cuando una opción tiene `isOther: true`, al seleccionarla aparece un input
 *    de texto adicional para que el usuario escriba su respuesta.
 *  • El valor se guarda como `{ value: "other", otherText: "..." }` o en el
 *    array de checkboxes como `{ value: "other", otherText: "..." }`.
 *
 * Exporta: PremiumRadio, PremiumCheckbox, PremiumYesNo, PremiumRank.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, Reorder, useDragControls } from "framer-motion";
import "./PremiumChoice.css";
import {
  Check,
  ChevronUp,
  ChevronDown,
  GripVertical,
  ListOrdered,
  Plus,
  X,
  Info,
  Edit,
} from "lucide-react";
import { cn } from "../../lib/utils.js";
import { Tooltip } from "./Tooltip.jsx";

/* ── Tokens de diseño refinado ── */
const REFINED_OPTION =
  "refined-option-card flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm transition-all duration-150 cursor-pointer text-left relative";

const REFINED_OPTION_HOVER =
  "hover:border-brand-400/40 hover:bg-surface-2/85 dark:hover:border-brand-300/40 dark:hover:bg-surface-2/95";

const REFINED_SELECTED =
  "refined-option-card--selected";

const REFINED_MEDALLION =
  "refined-medallion shrink-0 flex h-7 w-7 items-center justify-center rounded-md border relative z-10";

const REFINED_RANK_LEFT =
  "refined-rank-left flex items-center justify-center gap-2";

/* ── Input para opción "Otro" ── */
function OtherInput({
  value,
  onChange,
  disabled,
  error,
  placeholder,
  autoFocus,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
      className="mt-2.5 ml-14 w-full max-w-md"
    >
      <div className="relative">
        <Edit className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted/50 dark:text-slate-400/50" />
        <input
          type="text"
          value={value}
          onChange={onChange}
          disabled={disabled}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={cn(
            "w-full h-9 pl-10 pr-3 rounded-xl border bg-white/80 dark:bg-slate-900/80 text-sm transition-all duration-200",
            disabled
              ? "cursor-not-allowed bg-slate-50/40 dark:bg-slate-800/20 text-slate-400 border-slate-100/40 dark:border-slate-700/30 opacity-60"
              : "border-slate-300 dark:border-slate-700 hover:border-brand-400/60 focus:outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/12",
            error && "border-red-500"
          )}
        />
      </div>
    </motion.div>
  );
}

/* ── Utilidad de animación de entrada escalonada ── */
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.02,
    },
  },
};

/* ── Opción base: tarjeta de cristal con icono, label y estado ── */
function ChoiceOption({
  option,
  index,
  isSelected,
  disabled,
  error,
  variant, // "radio" | "checkbox" | "rank"
  onClick,
  onKeyDown,
  tabIndex = 0,
  showNumber,
  otherText,
  onOtherChange,
  isOtherActive,
}) {
  const Icon = option.icon ?? ListOrdered;
  const label = option.label ?? "";
  const desc = option.description ?? "";
  const isRank = variant === "rank";
  const isOtherOption = option.isOther === true;
  const showOtherInput = isOtherOption && isSelected && isOtherActive;

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (onKeyDown) onKeyDown(e);
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };

  const base = cn(
    REFINED_OPTION,
    disabled
      ? "cursor-not-allowed refined-option-card--disabled text-slate-400 border-slate-100/40 dark:border-slate-700/30 opacity-50"
      : REFINED_OPTION_HOVER,
    isSelected
      ? REFINED_SELECTED
      : "border-transparent",
    error && !isSelected ? "refined-option-card--error" : "",
    showNumber ? "pl-10" : "pl-4"
  );

  return (
    <div>
      <Tooltip
        content={desc}
        side="top"
        align="center"
        delay={90}
        disabled={disabled || !desc}
        contentClassName="bg-surface-2/95 dark:bg-slate-900/95 border border-line/70 text-ink"
      >
        <motion.button
          type="button"
          role={variant === "checkbox" ? "checkbox" : "radio"}
          aria-checked={isSelected ? "true" : "false"}
          aria-disabled={disabled}
          tabIndex={disabled ? -1 : tabIndex}
          disabled={disabled}
          onClick={onClick}
          onKeyDown={handleKeyDown}
          whileHover={
            !disabled && !isSelected
              ? { y: -4, scale: 1.01, transition: { duration: 0.12 } }
              : {}
          }
          whileTap={!disabled ? { scale: 0.98 } : {}}
          className={base}
        >
          {/* Número de posición (solo ranking) */}
          {showNumber && (
            <span
              className={cn(
                "absolute -left-4 top-2.5 flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold refined-rank-number",
                isSelected
                  ? "bg-brand-500 text-white border-brand-500 dark:bg-brand-400 dark:text-white dark:border-brand-400"
                  : "bg-white/60 dark:bg-slate-900/60 border-slate-300 dark:border-slate-700/50 text-ink/60 dark:text-slate-300"
              )}
            >
              {index + 1}
            </span>
          )}

          {/* Indicador de selección (check o punto de marca) — ahora a la izquierda */}
          <div
            className={cn(
              "shrink-0 flex items-center justify-center",
              isSelected
                ? variant === "checkbox"
                  ? "w-5 h-5 rounded-md refined-selection-mark refined-selection-mark--checkbox refined-selection-mark--checked"
                  : "w-4 h-4 rounded-full refined-selection-mark refined-selection-mark--checked"
                : variant === "checkbox"
                  ? "w-5 h-5 rounded-md refined-selection-mark refined-selection-mark--checkbox refined-selection-mark--unchecked"
                  : "w-4 h-4 rounded-full refined-selection-mark refined-selection-mark--unchecked"
            )}
          >
            {isSelected && variant === "checkbox" && (
              <Check className="h-3.5 w-3.5 text-white" />
            )}
          </div>

          <div className="flex-1 min-w-0 pl-2">
            <span
              className={cn(
                "block truncate",
                isSelected ? "refined-option-label--selected" : "refined-option-label",
                disabled ? "refined-option-label--disabled" : ""
              )}
            >
              {label}
            </span>
            {desc && (
              <span className="refined-option-description text-xs mt-0.5">
                {desc}
              </span>
            )}
          </div>

          {/* Medallón de icono de acento — ahora a la derecha */}
          <div className={cn(REFINED_MEDALLION)}>
            <Icon
              className={cn(
                "h-5 w-5 shrink-0 transition-colors duration-200 ease-out",
                isSelected && "text-white"
              )}
            />
          </div>

          {/* Chevron de orden (solo ranking) */}
          {isRank && (
            <div
              className={cn(
                "shrink-0 opacity-40 transition-opacity",
                isSelected ? "opacity-100" : "opacity-30"
              )}
            >
              <ChevronDown className="h-4 w-4 text-brand-500" />
            </div>
          )}
        </motion.button>
      </Tooltip>

      {/* Input para "Otro" cuando la opción está seleccionada */}
      {showOtherInput && (
        <OtherInput
          value={otherText}
          onChange={onOtherChange}
          disabled={disabled}
          error={error}
          placeholder={option.otherPlaceholder || (option.label ? `Especificar ${option.label.toLowerCase()}` : "Especificar")}
          autoFocus={isOtherActive}
        />
      )}
    </div>
  );
}

/* =====================================================================
   Opción múltiple (radio) — una sola selección entre varias tarjetas
   ===================================================================== */
export function PremiumRadio({
  label,
  options = [],
  value,
  onChange,
  disabled = false,
  error = false,
  required = false,
  t,
  className,
}) {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const selectedValue = value ?? "";

  const onKeyDown = useCallback(
    (e) => {
      if (disabled) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIndex((prev) => Math.min(prev + 1, options.length - 1));
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Home") {
        e.preventDefault();
        setFocusedIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setFocusedIndex(options.length - 1);
      }
    },
    [disabled, options.length]
  );

  return (
    <div className={cn("w-full", className)}>
      {label && (
        <label className="mb-2.5 block text-sm font-semibold text-ink dark:text-slate-100">
          {label}
          {required && <span className="ml-1 text-danger">*</span>}
        </label>
      )}
      <div
        role="radiogroup"
        aria-label={label || (t ? t("radio") : "Opción múltiple")}
        className="flex flex-col gap-1.5"
      >
        {options.map((option, i) => {
          const isSelected = selectedValue === (option.value ?? "");
          return (
            <ChoiceOption
              key={option.id ?? option.label ?? i}
              option={option}
              index={i}
              isSelected={isSelected}
              disabled={disabled}
              error={error}
              variant="radio"
              onClick={() => !disabled && onChange(option.value ?? "")}
              onKeyDown={(e) => onKeyDown(e)}
              tabIndex={focusedIndex === i ? 0 : -1}
            />
          );
        })}
      </div>
      {error && (
        <p className="mt-2 text-xs font-medium text-danger dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

/* =====================================================================
   Casillas (checkbox) — selección múltiple de tarjetas
   ===================================================================== */
export function PremiumCheckbox({
  label,
  options = [],
  value,
  onChange,
  disabled = false,
  error = false,
  required = false,
  t,
  className,
}) {
  const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
  const selectedSet = new Set(selectedValues.map(String));

  return (
    <div className={cn("w-full", className)}>
      {label && (
        <label className="mb-2.5 block text-sm font-semibold text-ink dark:text-slate-100">
          {label}
          {required && <span className="ml-1 text-danger">*</span>}
        </label>
      )}
      <div
        role="group"
        aria-label={label || (t ? t("checkbox") : "Casillas")}
        className="flex flex-col gap-1.5"
      >
        {options.map((option, i) => {
          const isSelected = selectedSet.has(String(option.value ?? ""));
          return (
            <ChoiceOption
              key={option.id ?? option.label ?? i}
              option={option}
              index={i}
              isSelected={isSelected}
              disabled={disabled}
              error={error}
              variant="checkbox"
              onClick={() => {
                if (disabled) return;
                const val = String(option.value ?? "");
                const next = isSelected
                  ? selectedValues.filter((v) => String(v) !== val)
                  : [...selectedValues, option.value ?? ""];
                onChange(next);
              }}
            />
          );
        })}
      </div>
      {error && (
        <p className="mt-2 text-xs font-medium text-danger dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

/* =====================================================================
   Sí / No — dos chips grandes estilo segmented control premium
   ===================================================================== */
export function PremiumYesNo({
  label,
  value,
  onChange,
  disabled = false,
  error = false,
  required = false,
  t,
  className,
  yesLabel,
  noLabel,
}) {
  const opts = [
    {
      value: "yes",
      label: yesLabel ?? (t ? t("yes") : "Sí"),
      icon: Check,
      desc: t ? t("yesDesc") : "Afirmativo",
    },
    {
      value: "no",
      label: noLabel ?? (t ? t("no") : "No"),
      icon: X,
      desc: t ? t("noDesc") : "Negativo",
    },
  ];

  return (
    <div className={cn("w-full", className)}>
      {label && (
        <label className="mb-2.5 block text-sm font-semibold text-ink dark:text-slate-100">
          {label}
          {required && <span className="ml-1 text-danger">*</span>}
        </label>
      )}
      <div
        role="radiogroup"
        aria-label={label || (t ? t("yes_no") : "Sí / No")}
        className="refined-seg-control flex w-full gap-1.5"
      >
        {opts.map(({ value: v, label: lbl, icon: Icon }) => {
          const isSelected = v === value;
          return (
            <motion.button
              key={v}
              type="button"
              role="radio"
              aria-checked={isSelected ? "true" : "false"}
              aria-disabled={disabled}
              tabIndex={disabled ? -1 : 0}
              disabled={disabled}
              onClick={() => !disabled && onChange(v)}
              onKeyDown={(e) => {
                if (disabled) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onChange(v);
                }
                if (
                  e.key === "ArrowLeft" ||
                  e.key === "ArrowRight"
                ) {
                  e.preventDefault();
                  onChange(v === "yes" ? "no" : "yes");
                }
              }}
              whileHover={!disabled && !isSelected ? { scale: 1.02 } : {}}
              whileTap={!disabled ? { scale: 0.97 } : {}}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-all duration-150",
                "refined-seg-item",
                disabled
                  ? "cursor-not-allowed refined-seg-item--disabled text-slate-400 border-slate-100/40 dark:border-slate-700/30 opacity-50"
                  : "hover:border-brand-400/30 hover:bg-surface-2/85 dark:hover:border-brand-300/30 dark:hover:bg-surface-2/95",
                isSelected ? "refined-seg-item--selected" : "border-transparent",
                error && !isSelected ? "refined-option-card--error" : ""
              )}
            >
              <div
                className={cn(
                  "shrink-0 flex h-6 w-6 items-center justify-center rounded-md border",
                  "refined-seg-medallion",
                  isSelected
                    ? "bg-brand-500 text-on-brand-500 border-brand-500 dark:bg-brand-400 dark:text-on-brand-400 dark:border-brand-400 shadow-[0_0_10px_rgba(0,210,255,0.35)] dark:shadow-[0_0_10px_rgba(0,210,255,0.15)]"
                    : "bg-surface-2/55 dark:bg-surface-2/45 border-slate-300 dark:border-slate-700/50 text-ink/55 dark:text-slate-400/55"
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <span className="text-fg dark:text-slate-100">{lbl}</span>
              <Info className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100 text-ink-muted/60 dark:text-slate-500/60" />
            </motion.button>
          );
        })}
      </div>
      {error && (
        <p className="mt-2 text-xs font-medium text-danger dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

/* =====================================================================
   Clasificación (rank) — "Podium Glass"

   Lista ordenable de cristal: cada posición es una tarjeta con asa de
   arrastre, medalla numerada (las tres primeras suben de intensidad de
   marca), icono, texto y controles. Las opciones aún sin ordenar esperan
   en una cuadrícula de tarjetas punteadas; al pulsar una, entra al final
   del orden con animación.

   • Arrastre con framer-motion `Reorder` (puntero + táctil), solo desde el
     asa; las medallas se renumeran en vivo y el valor se confirma al soltar.
   • Teclado: ↑ / ↓ sobre la tarjeta (o los botones) reordena; el foco
     vuelve al mismo control tras mover, quitar o añadir.
   • Semántica de lista (`ol`/`li`) en vez de falsos radios.
   • El valor sigue siendo el array de ids en orden elegido (mismo contrato).
   ===================================================================== */

/* Clave canónica de una opción: la misma que usaba `addOption` desde siempre. */
const rankKey = (o) => String(o?.id ?? o?.value ?? o?.label ?? "");

/* Escapa un valor para usarlo dentro de un selector de atributo. */
const cssEsc = (s) =>
  typeof CSS !== "undefined" && CSS.escape
    ? CSS.escape(String(s))
    : String(s).replace(/["\\]/g, "\\$&");

/* ── Posición ya ordenada ── */
function RankedOption({
  id,
  option,
  index,
  total,
  disabled,
  error,
  moveTo,
  removeOption,
  onCommit,
  t,
}) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const Icon = option.icon ?? ListOrdered;
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const tier = index < 3 ? String(index + 1) : "n";

  /* Solo reacciona cuando el foco está en la propia tarjeta: las flechas
     sobre los botones internos no deben mover la posición. */
  const onKeyDown = (e) => {
    if (disabled || e.target !== e.currentTarget) return;
    if (e.key === "ArrowUp" && !isFirst) {
      e.preventDefault();
      moveTo(index, index - 1, null);
    } else if (e.key === "ArrowDown" && !isLast) {
      e.preventDefault();
      moveTo(index, index + 1, null);
    }
  };

  return (
    <Reorder.Item
      as="li"
      value={id}
      dragListener={false}
      dragControls={controls}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
      whileDrag={{ scale: 1.02 }}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => {
        setDragging(false);
        onCommit();
      }}
      className="rank-item"
      data-dragging={dragging || undefined}
    >
      <div
        role="group"
        tabIndex={disabled ? -1 : 0}
        data-rank-id={id}
        data-tier={tier}
        data-disabled={disabled || undefined}
        data-error={error || undefined}
        aria-label={`Opción ${index + 1} de ${total}. ${option.label ?? "sin nombre"}.${
          disabled ? "" : " Usa las flechas arriba y abajo para reordenar."
        }`}
        onKeyDown={onKeyDown}
        className="rank-card"
      >
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
          onPointerDown={(e) => {
            if (!disabled) controls.start(e);
          }}
          className="rank-grip"
        >
          <GripVertical />
        </button>

        <span className="rank-badge" aria-hidden="true">
          {/* `key` re-monta el número al cambiar de posición: pequeño "pop" */}
          <span key={index}>{index + 1}</span>
        </span>

        <span className="rank-ico" aria-hidden="true">
          <Icon />
        </span>

        <span className="rank-text">
          <span className="rank-name">{option.label ?? ""}</span>
          {option.description && (
            <span className="rank-desc">{option.description}</span>
          )}
        </span>

        {!disabled && (
          <span className="rank-actions">
            <span className="rank-move">
              <button
                type="button"
                data-act="up"
                disabled={isFirst}
                onClick={(e) => {
                  e.stopPropagation();
                  moveTo(index, index - 1, "up");
                }}
                aria-label={t ? t("rankMoveUp") : "Subir posición"}
                className="rank-btn"
              >
                <ChevronUp />
              </button>
              <button
                type="button"
                data-act="down"
                disabled={isLast}
                onClick={(e) => {
                  e.stopPropagation();
                  moveTo(index, index + 1, "down");
                }}
                aria-label={t ? t("rankMoveDown") : "Bajar posición"}
                className="rank-btn"
              >
                <ChevronDown />
              </button>
            </span>
            <button
              type="button"
              data-act="remove"
              onClick={(e) => {
                e.stopPropagation();
                removeOption(index);
              }}
              aria-label={t ? t("rankRemove") : "Quitar del orden"}
              className="rank-btn rank-btn--danger"
            >
              <X />
            </button>
          </span>
        )}
      </div>
    </Reorder.Item>
  );
}

/* ── Opción disponible: pulsar la tarjeta la añade al final del orden ── */
function AvailableOption({ id, option, disabled, error, addOption }) {
  const Icon = option.icon ?? ListOrdered;
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.12 } }}
      className="rank-pool-item"
    >
      <button
        type="button"
        data-pool-id={id}
        data-error={error || undefined}
        disabled={disabled}
        onClick={() => addOption(option)}
        className="rank-add"
      >
        <span className="rank-ico" aria-hidden="true">
          <Icon />
        </span>
        <span className="rank-text">
          <span className="rank-name">{option.label ?? ""}</span>
          {option.description && (
            <span className="rank-desc">{option.description}</span>
          )}
        </span>
        <span className="rank-plus" aria-hidden="true">
          <Plus />
        </span>
      </button>
    </motion.li>
  );
}

export function PremiumRank({
  label,
  options = [],
  value,
  onChange,
  disabled = false,
  error = false,
  required = false,
  t,
  className,
}) {
  /*
   * `value` es un array de IDs de opciones en el orden elegido (p. ej.
   * ["opt_2", "opt_0", "opt_1"]). Se acepta tanto el id como el `value` de
   * la opción; internamente todo se normaliza a `rankKey` (id ?? value ??
   * label), que es lo que siempre ha emitido `onChange`.
   */
  const rootRef = useRef(null);
  const pendingFocus = useRef(null);
  const draftRef = useRef(null);
  const [draft, setDraft] = useState(null);
  const [announce, setAnnounce] = useState("");

  const byAlias = useMemo(() => {
    const map = new Map();
    options.forEach((o) => {
      map.set(rankKey(o), o);
      if (o.id != null && !map.has(String(o.id))) map.set(String(o.id), o);
      if (o.value != null && !map.has(String(o.value))) map.set(String(o.value), o);
    });
    return map;
  }, [options]);

  const ranked = useMemo(() => {
    const raw = Array.isArray(value) ? value : [];
    const seen = new Set();
    const out = [];
    raw.forEach((v) => {
      const opt = byAlias.get(String(v));
      if (!opt) return;
      const k = rankKey(opt);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(k);
    });
    return out;
  }, [value, byAlias]);

  /* Mientras se arrastra se muestra el borrador (las medallas se renumeran en
     vivo); el valor real solo se emite al soltar. */
  const view = draft ?? ranked;
  const rankedSet = useMemo(() => new Set(ranked), [ranked]);
  const available = options.filter((o) => !rankedSet.has(rankKey(o)));
  const complete = options.length > 0 && ranked.length === options.length;

  /* Devuelve el foco al control correcto tras reordenar, quitar o añadir:
     al mover el nodo en el DOM el navegador lo suelta. */
  useEffect(() => {
    const p = pendingFocus.current;
    if (!p) return;
    pendingFocus.current = null;
    if (Date.now() - p.at > 1500 || !rootRef.current) return;
    const el = p.sels
      .map((s) => rootRef.current.querySelector(s))
      .find((n) => n && !n.disabled);
    el?.focus({ preventScroll: true });
  }, [value]);

  const rankSel = (id) => `[data-rank-id="${cssEsc(id)}"]`;
  const poolSel = (id) => `[data-pool-id="${cssEsc(id)}"]`;

  const moveTo = useCallback(
    (fromIndex, toIndex, act) => {
      if (disabled || fromIndex === toIndex || toIndex < 0 || toIndex >= ranked.length) return;
      const next = [...ranked];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      pendingFocus.current = {
        at: Date.now(),
        sels: [act ? `${rankSel(moved)} [data-act="${act}"]` : rankSel(moved), rankSel(moved)],
      };
      const opt = byAlias.get(moved);
      setAnnounce(`${opt?.label ?? ""}: ${toIndex + 1}/${next.length}`);
      onChange(next);
    },
    [disabled, ranked, byAlias, onChange]
  );

  const addOption = useCallback(
    (opt) => {
      if (disabled) return;
      const id = rankKey(opt);
      if (rankedSet.has(id)) return;
      const at = available.findIndex((o) => rankKey(o) === id);
      const neighbour = available[at + 1] ?? available[at - 1];
      pendingFocus.current = {
        at: Date.now(),
        sels: [neighbour ? poolSel(rankKey(neighbour)) : rankSel(id)],
      };
      onChange([...ranked, id]);
    },
    [disabled, ranked, rankedSet, available, onChange]
  );

  const removeOption = useCallback(
    (index) => {
      if (disabled) return;
      const id = ranked[index];
      const next = ranked.filter((_, i) => i !== index);
      const neighbour = next[index] ?? next[index - 1];
      pendingFocus.current = {
        at: Date.now(),
        sels: [neighbour ? rankSel(neighbour) : poolSel(id), poolSel(id)],
      };
      onChange(next);
    },
    [disabled, ranked, onChange]
  );

  const setDraftBoth = useCallback((next) => {
    draftRef.current = next;
    setDraft(next);
  }, []);

  const commitDraft = useCallback(() => {
    const next = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (next && !disabled && next.join("\u0000") !== ranked.join("\u0000")) onChange(next);
  }, [disabled, ranked, onChange]);

  return (
    <div ref={rootRef} className={cn("rank-root w-full", className)}>
      {label && (
        <label className="mb-2.5 block text-sm font-semibold text-ink dark:text-slate-100">
          {label}
          {required && <span className="ml-1 text-danger">*</span>}
        </label>
      )}
      <div
        role="group"
        aria-label={label || (t ? t("rank") : "Clasificación")}
        className="rank-stack"
      >
        {view.length > 0 && (
          <>
            <div className="rank-head">
              <ListOrdered aria-hidden="true" />
              <span>{t ? t("rankOrder") : "Orden actual"}</span>
              <span className="rank-count" data-complete={complete || undefined}>
                {complete && <Check aria-hidden="true" />}
                {view.length}
                <i>/</i>
                {options.length}
              </span>
            </div>
            <Reorder.Group
              as="ol"
              axis="y"
              values={view}
              onReorder={(next) => !disabled && setDraftBoth(next)}
              className="rank-list"
            >
              <AnimatePresence initial={false}>
                {view.map((id, i) => {
                  const opt = byAlias.get(id);
                  if (!opt) return null;
                  return (
                    <RankedOption
                      key={id}
                      id={id}
                      option={opt}
                      index={i}
                      total={view.length}
                      disabled={disabled}
                      error={error}
                      moveTo={moveTo}
                      removeOption={removeOption}
                      onCommit={commitDraft}
                      t={t}
                    />
                  );
                })}
              </AnimatePresence>
            </Reorder.Group>
          </>
        )}

        {available.length > 0 && (
          <>
            {ranked.length > 0 && (
              <div className="rank-head">
                <Plus aria-hidden="true" />
                <span>{t ? t("rankAvailable") : "Disponibles para añadir"}</span>
                <span className="rank-count">{available.length}</span>
              </div>
            )}
            <ul className="rank-pool">
              <AnimatePresence initial={false}>
                {available.map((opt) => (
                  <AvailableOption
                    key={rankKey(opt)}
                    id={rankKey(opt)}
                    option={opt}
                    disabled={disabled}
                    error={error}
                    addOption={addOption}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </>
        )}

        {ranked.length === 0 && options.length > 0 && available.length === options.length && (
          <p className="rank-hint">
            <ListOrdered aria-hidden="true" />
            {t ? t("rankEmpty") : "Selecciona opciones para ordenar"}
          </p>
        )}
      </div>
      {error && (
        <p className="mt-2 text-xs font-medium text-danger dark:text-red-400">
          {error}
        </p>
      )}
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}

/* =====================================================================
   Animación de contenedor para lista de opciones (reutilizable)
   ===================================================================== */
export function ChoiceList({ children }) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="flex flex-col gap-2"
    >
      <AnimatePresence mode="wait">{children}</AnimatePresence>
    </motion.div>
  );
}
