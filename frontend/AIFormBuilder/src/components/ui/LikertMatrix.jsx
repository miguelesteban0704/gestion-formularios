"use client";

import { useId, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "../../lib/utils.js";
import "./LikertMatrix.css";

/** Escalas listas para el builder (5 puntos). */
export const LIKERT_PRESETS = {
  agreement: ["Muy en desacuerdo", "En desacuerdo", "Neutral", "De acuerdo", "Muy de acuerdo"],
  satisfaction: ["Muy insatisfecho", "Insatisfecho", "Neutral", "Satisfecho", "Muy satisfecho"],
  frequency: ["Nunca", "Rara vez", "A veces", "Casi siempre", "Siempre"],
};

/** Convierte una lista de textos en columnas { value, label } (1..n). */
export const likertColumns = (labels = LIKERT_PRESETS.agreement) =>
  labels.map((label, i) => ({ value: i + 1, label }));

const has = (v) => v !== undefined && v !== null && v !== "";

/** Útil para validar `required`: todas las filas respondidas. */
export const isLikertComplete = (rows = [], value = {}) =>
  rows.length > 0 && rows.every((r) => has(value?.[r.id]));

/**
 * Matriz Likert: varias afirmaciones (filas) con la misma escala (columnas).
 * value: { [rowId]: columnValue } · onChange(nextValue)
 */
export function LikertMatrix({
  label,
  description,
  ariaLabel,
  rows = [],
  columns = likertColumns(),
  value = {},
  onChange = () => {},
  disabled = false,
  required = false,
  error = false,
  showProgress = true,
  className,
  language = "es",
}) {
  const uid = useId();
  const [hot, setHot] = useState(null);
  const en = language === "en";
  const n = columns.length;
  const total = rows.length;
  const done = rows.filter((r) => has(value?.[r.id])).length;
  const complete = total > 0 && done === total;
  const hint = n > 1 ? `${columns[0].label} → ${columns[n - 1].label}` : "";

  const pick = (rowId, v) => onChange({ ...value, [rowId]: v });

  return (
    <div
      role="group"
      aria-labelledby={label ? `${uid}-label` : undefined}
      aria-label={label ? undefined : ariaLabel}
      aria-describedby={typeof error === "string" ? `${uid}-err` : undefined}
      className={cn("lk", className)}
      style={{ "--n": n }}
    >
      {(label || (showProgress && total > 0)) && (
        <div className="lk-top">
          <div className="min-w-0">
            {label && (
              <p id={`${uid}-label`} className="lk-title">
                {label}
                {required && <span className="ml-1 text-red-500">*</span>}
              </p>
            )}
            {description && <p className="lk-desc">{description}</p>}
          </div>
          {showProgress && total > 0 && (
            <div
              className={cn("lk-progress", complete && "lk-progress--done")}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
              aria-label={en ? "Answered" : "Respondidas"}
            >
              <span className="lk-count">
                {complete ? <Check className="h-3.5 w-3.5" /> : <><b>{done}</b>/{total}</>}
              </span>
              <span className="lk-bar"><i style={{ transform: `scaleX(${done / total})` }} /></span>
            </div>
          )}
        </div>
      )}

      {/* Encabezados de la escala (escritorio); en móvil cada fila usa su leyenda */}
      <div className="lk-head" aria-hidden="true">
        <span />
        <div className="lk-heads">
          {columns.map((c, ci) => (
            <span key={c.value} className="lk-head-label" data-hot={hot === ci || undefined}>
              {c.label}
            </span>
          ))}
        </div>
      </div>

      <div className="lk-rows">
        {rows.map((row, ri) => {
          const sel = columns.findIndex((c) => c.value === value?.[row.id]);
          const answered = sel >= 0;
          const missing = Boolean(error) && !answered;
          return (
            <div
              key={row.id}
              className={cn("lk-row", answered && "lk-row--done", missing && "lk-row--missing")}
              style={{ "--i": ri, "--fill": answered ? sel / Math.max(n - 1, 1) : 0 }}
            >
              <span id={`${uid}-${row.id}`} className="lk-stmt">
                <em className="lk-idx">{String(ri + 1).padStart(2, "0")}</em>
                {row.label}
              </span>

              <div className="lk-scale-wrap">
                <div
                  role="radiogroup"
                  aria-labelledby={`${uid}-${row.id}`}
                  aria-required={required || undefined}
                  className="lk-scale"
                >
                  <span className="lk-track" aria-hidden="true" />
                  {columns.map((c, ci) => (
                    <label
                      key={c.value}
                      className="lk-opt"
                      onMouseEnter={() => setHot(ci)}
                      onMouseLeave={() => setHot(null)}
                      onFocus={() => setHot(ci)}
                      onBlur={() => setHot(null)}
                    >
                      <input
                        type="radio"
                        className="lk-input"
                        name={`${uid}-${row.id}`}
                        checked={ci === sel}
                        disabled={disabled}
                        aria-label={c.label}
                        onChange={() => pick(row.id, c.value)}
                      />
                      <span className="lk-dot" data-state={ci === sel ? "on" : ci < sel ? "passed" : "off"}>
                        <Check className="lk-check" />
                      </span>
                    </label>
                  ))}
                </div>
                <span className="lk-caption" aria-hidden="true">{answered ? columns[sel].label : hint}</span>
              </div>
            </div>
          );
        })}
      </div>

      {typeof error === "string" && error && (
        <p id={`${uid}-err`} role="alert" className="mt-3 text-xs font-medium text-red-500 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
