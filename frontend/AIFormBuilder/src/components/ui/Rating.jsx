import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Star } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { RATING_RANGE_LABEL_KEYS, scaleStepLabel } from "../../lib/fieldTypes.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";

/* Color dinámico por rango: 1-2 peligro, 3 aviso, 4-5 éxito. */
const rangeFor = (n) => {
  if (n <= 2) return { color: "danger" };
  if (n === 3) return { color: "warning" };
  return { color: "success" };
};

/* Descriptor de un valor: manda el texto que el autor escribió para ese
   valor en la configuración del campo (`scale.labels`, con los anclas de los
   extremos como respaldo); si no hay ninguno, la palabra por defecto del
   idioma activo (1–5) y, fuera de ese rango, el propio número. */
const rangeLabel = (n, t, scaleCtx) =>
  scaleStepLabel(scaleCtx, n) || (RATING_RANGE_LABEL_KEYS[n] ? t(RATING_RANGE_LABEL_KEYS[n]) : String(n));

/* Número normalizado de la escala, o null si no hay valor válido. */
const scaleValue = (value, min, max) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/* Navegación de teclado con foco móvil (roving tabindex) sobre un radiogroup. */
function useRatingKeyboard({ min, max, value, onChange, disabled }) {
  const [focused, setFocused] = useState(() => scaleValue(value, min, max) ?? min);
  const buttons = useRef([]);

  const move = useCallback(
    (next) => {
      if (disabled) return;
      const clamped = Math.min(max, Math.max(min, next));
      setFocused(clamped);
      buttons.current?.[clamped - min]?.focus({ preventScroll: true });
    },
    [disabled, min, max]
  );

  const onKeyDown = useCallback(
    (e, n) => {
      if (disabled) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        move(n < max ? n + 1 : n);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        move(n > min ? n - 1 : n);
      } else if (e.key === "Home") {
        e.preventDefault();
        move(min);
      } else if (e.key === "End") {
        e.preventDefault();
        move(max);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onChange(n);
      }
    },
    [disabled, min, max, move, onChange]
  );

  return { focused, setFocused, buttons, onKeyDown };
}

/* Teclas que mueven el foco: con ellas se previsualiza el valor enfocado. */
const NAV_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);
const SPARKS = [0, 60, 120, 180, 240, 300];

/**
 * Valoración numérica «píldora de cristal».
 *
 * Una pista de vidrio hundido aloja los números; un orbe luminoso (spring) se
 * desliza tras ellos hasta el valor activo y toma el color de su rango
 * (1-2 peligro, 3 aviso, 4-5 éxito). Al pasar el cursor (o mover el foco con el
 * teclado) se previsualiza el valor; al elegir, una onda y unas chispas salen
 * del orbe. A la derecha, lectura en vivo con nota y descriptor. El
 * deslizamiento se hace con `translate` y el color con una propiedad
 * registrada (`--rs-c`), así que todo es composición GPU sin saltos de layout.
 * Estilos en index.css (clases `rs-*`). Contrato de props intacto.
 */
export function ScoreRating({
  label,
  value = 0,
  onChange,
  disabled = false,
  error,
  min = 1,
  max = 5,
  labels = [],
  minLabel = "",
  maxLabel = "",
}) {
  const scaleCtx = { min, max, labels, minLabel, maxLabel };
  const { t } = useLanguage();
  const [hovered, setHovered] = useState(null);
  const [keyboard, setKeyboard] = useState(false);
  const [burst, setBurst] = useState({ id: 0 });

  const pick = useCallback(
    (n) => {
      if (disabled) return;
      onChange(n);
      setBurst((b) => ({ id: b.id + 1 }));
    },
    [disabled, onChange]
  );

  const { focused, setFocused, buttons, onKeyDown } = useRatingKeyboard({
    min,
    max,
    value,
    onChange: pick,
    disabled,
  });

  const selected = scaleValue(value, min, max);
  const preview = disabled ? null : hovered ?? (keyboard ? focused : null);
  const shown = preview ?? selected;
  const isPreview = preview != null && preview !== selected;
  const tone = shown != null ? rangeFor(shown).color : "idle";
  const total = max - min + 1;

  /* El orbe recuerda su última casilla para replegarse donde estaba, y la
     primera vez que aparece salta directo a su sitio en vez de cruzar la pista
     desde el 1. Se actualiza tras pintar, de ahí que viva en refs. */
  const lastIdx = useRef(0);
  const wasActive = useRef(false);
  const idx = shown != null ? shown - min : lastIdx.current;
  const jump = shown != null && !wasActive.current;
  useEffect(() => {
    if (shown != null) lastIdx.current = shown - min;
    wasActive.current = shown != null;
  });

  return (
    <div
      className={cn("rs w-full text-ink dark:text-slate-100", disabled && "rs--disabled")}
      style={{ "--rs-n": total, "--rs-i": idx }}
      data-tone={tone}
      data-active={shown != null || undefined}
      data-preview={isPreview || undefined}
      data-jump={jump || undefined}
      data-error={error ? "true" : undefined}
    >
      {label && (
        <label className="mb-2 block text-sm font-medium text-ink dark:text-slate-100">
          {label}
        </label>
      )}

      <div className="rs-row">
        <div
          role="radiogroup"
          aria-label={label || t("field_score_rating")}
          aria-invalid={error ? true : undefined}
          aria-disabled={disabled || undefined}
          className="rs-track"
          onPointerLeave={() => setHovered(null)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setKeyboard(false);
          }}
        >
          {/* Orbe luminoso que se desliza hasta el valor activo */}
          <span className="rs-thumb" aria-hidden="true">
            {burst.id > 0 && (
              <span className="rs-burst" key={burst.id}>
                <b className="rs-shock" />
                {SPARKS.map((a) => (
                  <i key={a} style={{ "--a": `${a}deg` }} />
                ))}
              </span>
            )}
          </span>

          {[...Array(total)].map((_, i) => {
            const n = min + i;
            const isSelected = selected === n;
            return (
              <button
                key={n}
                ref={(el) => (buttons.current[i] = el)}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${n} ${t("ratingScaleOf")} ${max}: ${rangeLabel(n, t, scaleCtx)}`}
                tabIndex={focused === n ? 0 : -1}
                disabled={disabled}
                className="rs-cell"
                data-range={rangeFor(n).color}
                data-on={shown === n || undefined}
                data-selected={isSelected || undefined}
                onClick={() => pick(n)}
                onFocus={() => setFocused(n)}
                onKeyDown={(e) => {
                  if (NAV_KEYS.has(e.key)) setKeyboard(true);
                  onKeyDown(e, n);
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse" || disabled) return;
                  setKeyboard(false);
                  setHovered(n);
                }}
              >
                <span className="rs-num">{n}</span>
              </button>
            );
          })}
        </div>

        {/* Lectura en vivo: nota y descriptor del valor que se está viendo */}
        <div className="rs-readout" aria-hidden="true">
          <span className="rs-score">
            <b key={shown ?? "none"}>{shown ?? "–"}</b>
            <i>/{max}</i>
          </span>
          {shown != null && (
            <span className="rs-word" key={`w${shown}`}>
              {rangeLabel(shown, t, scaleCtx)}
            </span>
          )}
        </div>
      </div>

      {/* Anuncio para lectores de pantalla: solo cuando se elige un valor */}
      <span className="sr-only" aria-live="polite">
        {selected != null ? `${selected} ${t("ratingScaleOf")} ${max}: ${rangeLabel(selected, t, scaleCtx)}` : ""}
      </span>
    </div>
  );
}

/**
 * Valoración por estrellas «cápsula de cristal».
 *
 * Todas las estrellas encendidas comparten el color del valor actual
 * (1-2 peligro, 3 aviso, 4-5 éxito) y un «líquido» luminoso se desliza tras
 * ellas hasta la estrella activa. Al pasar el cursor (o mover el foco con el
 * teclado) se previsualiza el valor; al elegir, una onda recorre las estrellas
 * y salta una chispa. A la derecha, una lectura en vivo con nota y descriptor.
 * Estilos en index.css (clases `rt-*`). Contrato de props intacto.
 */
export function StarRating({
  label,
  value = 0,
  onChange,
  disabled = false,
  error,
  min = 1,
  max = 5,
  labels = [],
  minLabel = "",
  maxLabel = "",
}) {
  const scaleCtx = { min, max, labels, minLabel, maxLabel };
  const { t } = useLanguage();
  const gradId = `rt-grad-${useId().replace(/:/g, "")}`;
  const [hovered, setHovered] = useState(null);
  const [keyboard, setKeyboard] = useState(false);
  const [burst, setBurst] = useState({ n: null, id: 0 });

  const pick = useCallback(
    (n) => {
      if (disabled) return;
      onChange(n);
      setBurst((b) => ({ n, id: b.id + 1 }));
    },
    [disabled, onChange]
  );

  const { focused, setFocused, buttons, onKeyDown } = useRatingKeyboard({
    min,
    max,
    value,
    onChange: pick,
    disabled,
  });

  const selected = scaleValue(value, min, max);
  const preview = disabled ? null : hovered ?? (keyboard ? focused : null);
  const shown = preview ?? selected;
  const isPreview = preview != null && preview !== selected;
  const tone = shown != null ? rangeFor(shown).color : "idle";
  const count = shown != null ? shown - min + 1 : 0;

  return (
    <div
      className={cn("rt w-full text-ink dark:text-slate-100", disabled && "rt--disabled")}
      data-tone={tone}
      data-preview={isPreview || undefined}
      data-error={error ? "true" : undefined}
    >
      {label && <label className="mb-2 block text-sm font-medium">{label}</label>}

      <div className="rt-row">
        <div
          role="radiogroup"
          aria-label={label || t("field_quality_rating")}
          aria-invalid={error ? true : undefined}
          aria-disabled={disabled || undefined}
          className="rt-track"
          style={{ "--rt-n": count }}
          onPointerLeave={() => setHovered(null)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setKeyboard(false);
          }}
        >
          {/* Degradado compartido por todas las estrellas encendidas */}
          <svg className="rt-defs" width="0" height="0" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0.25" y2="1">
                <stop offset="0" style={{ stopColor: "color-mix(in oklab, var(--rt-c) 55%, white)" }} />
                <stop offset="1" style={{ stopColor: "var(--rt-c)" }} />
              </linearGradient>
            </defs>
          </svg>

          {/* «Líquido» que se desliza hasta la estrella activa */}
          <span className="rt-fill" aria-hidden="true">
            {burst.id > 0 && <span className="rt-sheen" key={burst.id} />}
          </span>

          {[...Array(max - min + 1)].map((_, i) => {
            const n = min + i;
            const on = shown != null && n <= shown;
            const isSelected = selected === n;
            return (
              <button
                key={n}
                ref={(el) => (buttons.current[i] = el)}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${n} ${t("ratingScaleOf")} ${max}: ${rangeLabel(n, t, scaleCtx)}`}
                tabIndex={focused === n ? 0 : -1}
                disabled={disabled}
                className="rt-star"
                style={{ "--i": i }}
                data-on={on || undefined}
                data-selected={isSelected || undefined}
                onClick={() => pick(n)}
                onFocus={() => setFocused(n)}
                onKeyDown={(e) => {
                  if (NAV_KEYS.has(e.key)) setKeyboard(true);
                  onKeyDown(e, n);
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse" || disabled) return;
                  setKeyboard(false);
                  setHovered(n);
                }}
              >
                <Star className="rt-glyph rt-glyph--idle" aria-hidden="true" />
                <Star
                  className="rt-glyph rt-glyph--lit"
                  style={{ fill: `url(#${gradId})` }}
                  aria-hidden="true"
                />
                {burst.id > 0 && burst.n === n && (
                  <span className="rt-burst" key={burst.id} aria-hidden="true">
                    <b className="rt-shock" />
                    {SPARKS.map((a) => (
                      <i key={a} style={{ "--a": `${a}deg` }} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Lectura en vivo: nota y descriptor del valor que se está viendo */}
        <div className="rt-readout" aria-hidden="true">
          <span className="rt-score">
            <b key={shown ?? "none"}>{shown ?? "–"}</b>
            <i>/{max}</i>
          </span>
          <span className="rt-word" key={`w${shown ?? "none"}`}>
            {shown != null ? rangeLabel(shown, t, scaleCtx) : "\u00a0"}
          </span>
        </div>
      </div>

      {/* Anuncio para lectores de pantalla: solo cuando se elige un valor */}
      <span className="sr-only" aria-live="polite">
        {selected != null ? `${selected} ${t("ratingScaleOf")} ${max}: ${rangeLabel(selected, t, scaleCtx)}` : ""}
      </span>
    </div>
  );
}
