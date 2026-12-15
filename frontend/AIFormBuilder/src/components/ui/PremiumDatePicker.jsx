import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarCheck, CalendarClock, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, X } from "lucide-react";

/**
 * PremiumDatePicker — concepto "Aurora Glass".
 *
 * Campo: cápsula de cristal con una «ficha de calendario» (mes + día) y la fecha
 * escrita en claro. Calendario: cabecera de marca con la fecha en vivo, días como
 * gemas, vista de meses, transiciones direccionales y hoja inferior en móvil.
 *
 * Es autocontenido para verse igual en el builder, la vista previa y el formulario
 * publicado: inyecta su propio CSS (una vez por documento) y monta el calendario en
 * un portal, copiando las variables de tema del lugar donde está el campo.
 *
 * Hora (activa por defecto; `withTime={false}` la apaga): aparecen las pestañas
 * «Fecha | Hora». La hora se elige
 * con dos ruedas de desplazamiento con imán (horas y minutos), una lectura digital en
 * vivo, AM/PM en formato de 12 h y atajos rápidos. Con `withTime={false}` el componente
 * se comporta exactamente igual que antes (solo fecha).
 *
 * Contrato de datos (sin cambios para FieldRenderer):
 *   - value: string "YYYY-MM-DD"   - onChange(value: string)   - language: "es" | "en"
 *   - con `withTime` (por defecto): "YYYY-MM-DDTHH:mm" (hora local de pared, sin zona horaria; es el
 *     mismo formato que <input type="datetime-local">). Un valor antiguo solo con fecha
 *     se sigue leyendo; la hora se completa al confirmar.
 * Props opcionales: `id`, `withTime` (true), `hour12` (por defecto true en "en"),
 * `minuteStep` (1; 1-30).
 */

const LABELS = {
  es: {
    title: "Seleccionar fecha",
    today: "Hoy",
    pick: "Elige un día",
    prevMonth: "Mes anterior",
    nextMonth: "Mes siguiente",
    prevYear: "Año anterior",
    nextYear: "Año siguiente",
    chooseMonth: "Elegir mes y año",
    apply: "Confirmar",
    cancel: "Cancelar",
    clear: "Borrar fecha",
    close: "Cerrar",
    selected: "Seleccionada",
    titleDT: "Seleccionar fecha y hora",
    tabDate: "Fecha",
    tabTime: "Hora",
    hours: "Horas",
    minutes: "Minutos",
    now: "Ahora",
    period: "AM o PM",
    quickTimes: "Horas rápidas",
  },
  en: {
    title: "Select date",
    today: "Today",
    pick: "Pick a day",
    prevMonth: "Previous month",
    nextMonth: "Next month",
    prevYear: "Previous year",
    nextYear: "Next year",
    chooseMonth: "Choose month and year",
    apply: "Confirm",
    cancel: "Cancel",
    clear: "Clear date",
    close: "Close",
    selected: "Selected",
    titleDT: "Select date and time",
    tabDate: "Date",
    tabTime: "Time",
    hours: "Hours",
    minutes: "Minutes",
    now: "Now",
    period: "AM or PM",
    quickTimes: "Quick times",
  },
};

const FULL_WEEKDAYS = {
  es: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"],
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
};

const MONTHS = {
  es: ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

/* Variables del tema que se copian al portal para que el calendario herede la marca. */
const THEME_VARS = [
  "--color-brand-50", "--color-brand-100", "--color-brand-200", "--color-brand-300", "--color-brand-400",
  "--color-brand-500", "--color-brand-600", "--color-brand-700", "--color-brand-800", "--color-brand-900",
  "--color-brand-950", "--color-on-brand-600", "--color-ink", "--color-danger", "--font-display",
];

const STYLE_ID = "pdp-styles-v2";

/* ───────────────────────────── Utilidades de fecha ───────────────────────────── */

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function isSameDay(a, b) {
  if (!a || !b) return false;
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatDateISO(d) {
  if (!d || isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Parsea "YYYY-MM-DD" en hora local.
 * new Date("YYYY-MM-DD") se interpreta como UTC y, en zonas horarias detrás de UTC
 * (p. ej. Cuba UTC-5), retrocede un día al leer getDate().
 */
function parseISODate(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}

const pad2 = (n) => String(n).padStart(2, "0");

/* Ajusta los minutos a la rejilla de `step` sin salirse de la hora (59 como tope). */
const snapMinute = (m, step) => Math.min(Math.floor(59 / step) * step, Math.round(m / step) * step);

const nowTime = (step) => {
  const d = new Date();
  return { h: d.getHours(), m: snapMinute(d.getMinutes(), step) };
};

const formatDateTimeISO = (d, t) => `${formatDateISO(d)}T${pad2(t.h)}:${pad2(t.m)}`;

function formatTime({ h, m }, use12) {
  if (!use12) return `${pad2(h)}:${pad2(m)}`;
  return `${h % 12 || 12}:${pad2(m)} ${h >= 12 ? "PM" : "AM"}`;
}

/** Lee "YYYY-MM-DD" o "YYYY-MM-DDTHH:mm" (hora local de pared) → { date, time|null }. */
function parseValue(s, step) {
  if (!s) return { date: null, time: null };
  const m = String(s).match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2})?)?$/);
  if (!m) return { date: null, time: null };
  const date = parseISODate(m[1]);
  let time = null;
  if (date && m[2] != null) {
    const h = Number(m[2]);
    const mi = Number(m[3]);
    if (h < 24 && mi < 60) time = { h, m: snapMinute(mi, step) };
  }
  return { date, time };
}

/* ───────────────────────── Entorno: estilos, tema y portal ───────────────────────── */

/** Inyecta el CSS una sola vez en el documento (o en el shadow root) donde vive el campo. */
function ensureStyles(node) {
  if (!node) return;
  const root = node.getRootNode();
  const mount = root.nodeType === 11 && root.host ? root : node.ownerDocument.head;
  if (mount.querySelector(`#${STYLE_ID}`)) return;
  const el = node.ownerDocument.createElement("style");
  el.id = STYLE_ID;
  el.textContent = PDP_CSS;
  mount.appendChild(el);
}

/** Lee del campo el tema (claro/oscuro) y las variables de marca para el portal. */
function readHost(node) {
  const doc = node.ownerDocument;
  const cs = doc.defaultView.getComputedStyle(node);
  const vars = {};
  THEME_VARS.forEach((v) => {
    const val = cs.getPropertyValue(v).trim();
    if (val) vars[v] = val;
  });
  let dark = !!node.closest(".dark, [data-theme='dark']");
  if (!dark) {
    // Texto claro ⇒ superficie oscura (válido para cualquier sintaxis de color CSS).
    try {
      const ctx = doc.createElement("canvas").getContext("2d");
      ctx.fillStyle = cs.color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      dark = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.6;
    } catch {
      /* sin canvas: se queda en claro */
    }
  }
  const root = node.getRootNode();
  const target = root.nodeType === 11 && root.host ? root : doc.body;
  return { target, dark, vars };
}

const stop = (e) => e.stopPropagation();

/* ─────────────────────────────────── Componente ─────────────────────────────────── */

export function PremiumDatePicker({
  value,
  onChange,
  disabled = false,
  language = "es",
  required = false,
  error = false,
  placeholder,
  id,
  withTime = true,
  hour12,
  minuteStep = 1,
}) {
  const lang = LABELS[language] ? language : "es";
  const L = LABELS[lang];
  const use12 = hour12 ?? lang === "en";
  const minStep = Math.min(30, Math.max(1, Math.floor(Number(minuteStep)) || 1));
  const title = withTime ? L.titleDT : L.title;
  const fmtTime = (t) => formatTime(t, use12);
  const weekdays = useMemo(() => FULL_WEEKDAYS[lang].map((w) => w.slice(0, 3)), [lang]);
  const fmt = useMemo(
    () => ({
      long: new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric" }),
      full: new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      wd: new Intl.DateTimeFormat(lang, { weekday: "long" }),
      mon: new Intl.DateTimeFormat(lang, { month: "short" }),
    }),
    [lang]
  );

  const uid = useId().replace(/:/g, "");
  const triggerId = id || `pdp-trigger-${uid}`;
  const dialogId = `pdp-dialog-${uid}`;

  const parsed = useMemo(() => parseValue(value, minStep), [value, minStep]);
  const valueDate = parsed.date;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState("days"); // "days" | "months"
  const [dir, setDir] = useState("next");
  const [viewDate, setViewDate] = useState(() => monthStart(valueDate || new Date()));
  const [selected, setSelected] = useState(valueDate);
  const [hover, setHover] = useState(null);
  const [host, setHost] = useState(null);
  const [time, setTime] = useState(() => parsed.time || nowTime(minStep));
  const [col, setCol] = useState("h"); // columna activa en la lectura digital

  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const dialogRef = useRef(null);

  useLayoutEffect(() => ensureStyles(wrapRef.current), []);

  // Sincroniza vista y selección con el valor entrante SOLO con el diálogo
  // cerrado: abierto, manda la elección en curso (día clicado o navegado y hora
  // de las ruedas). Sin esta guarda, un cambio del valor del padre a mitad de
  // elección (re-renders de la vista previa del builder) borraba `selected` y
  // el botón Confirmar nunca se habilitaba.
  useEffect(() => {
    if (open) return;
    setSelected(valueDate);
    if (valueDate) setViewDate(monthStart(valueDate));
  }, [valueDate, open]);

  const pH = parsed.time?.h;
  const pM = parsed.time?.m;
  useEffect(() => {
    if (!open && pH != null) setTime({ h: pH, m: pM });
  }, [pH, pM, open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const today = startOfDay(new Date());

  const daysInView = useMemo(() => {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // lunes = 0
    const total = new Date(year, month + 1, 0).getDate();
    const days = [];
    for (let i = startOffset - 1; i >= 0; i--) days.push({ date: new Date(year, month, -i), currentMonth: false });
    for (let d = 1; d <= total; d++) days.push({ date: new Date(year, month, d), currentMonth: true });
    for (let d = 1, n = 42 - days.length; d <= n; d++) days.push({ date: new Date(year, month + 1, d), currentMonth: false });
    return Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7));
  }, [year, month]);

  // ---------- Acciones ----------
  const goTo = (d) => {
    const target = monthStart(d);
    setDir(target.getTime() >= viewDate.getTime() ? "next" : "prev");
    setViewDate(target);
  };
  const step = (n) => goTo(view === "months" ? new Date(year + n, month, 1) : new Date(year, month + n, 1));

  const openPicker = () => {
    if (disabled || !triggerRef.current) return;
    setHost(readHost(triggerRef.current));
    setSelected(valueDate);
    setViewDate(monthStart(valueDate || new Date()));
    setView("days");
    setHover(null);
    setTime(parsed.time || nowTime(minStep));
    setCol("h");
    setOpen(true);
  };
  const closePicker = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };
  const commit = (d, t = time) => {
    setSelected(d);
    onChange?.(withTime ? formatDateTimeISO(d, t) : formatDateISO(d));
    closePicker();
  };
  /* Con hora, elegir un día no cierra: el día queda elegido y Confirmar se
     habilita (la hora en curso ya es válida) para cerrar con fecha + hora. Si
     el día tocado es del mes vecino, la vista le sigue a su mes. */
  const pickDay = (d) => {
    setSelected(d);
    if (!withTime) {
      commit(d);
    } else if (d.getMonth() !== month || d.getFullYear() !== year) {
      goTo(d);
    }
  };
  const pickMonth = (i) => {
    goTo(new Date(year, i, 1));
    setView("days");
    dialogRef.current?.focus({ preventScroll: true });
  };

  // ---------- Bloqueo de scroll + foco en el diálogo ----------
  useEffect(() => {
    if (!open) return undefined;
    const doc = wrapRef.current?.ownerDocument || document;
    const { body, documentElement } = doc;
    const prev = { overflow: body.style.overflow, pad: body.style.paddingRight };
    const sw = (doc.defaultView?.innerWidth || 0) - documentElement.clientWidth;
    body.style.overflow = "hidden";
    if (sw > 0) body.style.paddingRight = `${sw}px`;
    const raf = requestAnimationFrame(() => dialogRef.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(raf);
      body.style.overflow = prev.overflow;
      body.style.paddingRight = prev.pad;
    };
  }, [open]);

  // ---------- Teclado ----------
  const onDialogKeyDown = (e) => {
    e.stopPropagation(); // los atajos del builder no deben reaccionar aquí
    const k = e.key;
    if (k === "Escape") {
      e.preventDefault();
      closePicker();
      return;
    }
    if (k === "Tab") {
      const f = [...dialogRef.current.querySelectorAll("button:not([disabled]):not([tabindex='-1'])")];
      if (!f.length) return;
      const active = e.target.ownerDocument.activeElement;
      if (e.shiftKey && (active === f[0] || active === dialogRef.current)) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && active === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
      return;
    }
    if (view === "months") {
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[k];
      if (delta) {
        e.preventDefault();
        goTo(new Date(year, month + delta, 1));
      } else if ((k === "Enter" || k === " ") && e.target === e.currentTarget) {
        e.preventDefault();
        setView("days");
      }
      return;
    }
    if ((k === "Enter" || k === " ") && e.target === e.currentTarget) {
      e.preventDefault();
      if (selected) commit(selected);
      return;
    }
    const base = selected || today;
    const weekPos = (base.getDay() + 6) % 7;
    const shift = (n) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + n);
    const jump = (m) => {
      const mo = base.getMonth() + m;
      const lastDay = new Date(base.getFullYear(), mo + 1, 0).getDate();
      return new Date(base.getFullYear(), mo, Math.min(base.getDate(), lastDay));
    };
    const next = {
      ArrowLeft: () => shift(-1),
      ArrowRight: () => shift(1),
      ArrowUp: () => shift(-7),
      ArrowDown: () => shift(7),
      Home: () => shift(-weekPos),
      End: () => shift(6 - weekPos),
      PageUp: () => jump(e.shiftKey ? -12 : -1),
      PageDown: () => jump(e.shiftKey ? 12 : 1),
    }[k]?.();
    if (next) {
      e.preventDefault();
      setSelected(next);
      if (next.getMonth() !== month || next.getFullYear() !== year) goTo(next);
    }
  };

  // ---------- Presentación ----------
  const clearable = !required && !!valueDate && !disabled;
  /* Confirmar se habilita cuando ya hay fecha elegida y, con hora activa, una
     hora en curso válida (la inicial del valor o la tocada en las ruedas). */
  const canConfirm = !!selected && (!withTime || (!!time && !isNaN(time.h) && !isNaN(time.m)));
  const heroDate = hover || selected;
  const heroLabel = heroDate && `${MONTHS[lang][heroDate.getMonth()]} ${heroDate.getFullYear()}`;

  return (
    <div ref={wrapRef} className="pdp-wrap" data-error={error ? "true" : undefined} onClick={stop}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        className={`pdp-trigger${clearable ? " pdp-trigger--clr" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-label={valueDate ? `${title}: ${fmt.long.format(valueDate)}${parsed.time ? `, ${fmtTime(parsed.time)}` : ""}` : title}
        onClick={() => (open ? closePicker() : openPicker())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            openPicker();
          }
        }}
      >
        {valueDate ? (
          <span className="pdp-tile" aria-hidden="true">
            <span className="pdp-tile-mon">{fmt.mon.format(valueDate).replace(".", "")}</span>
            <span className="pdp-tile-day">{valueDate.getDate()}</span>
          </span>
        ) : (
          <span className="pdp-tile pdp-tile--empty" aria-hidden="true">
            {withTime ? (
              <CalendarClock className="h-[1.15rem] w-[1.15rem]" strokeWidth={1.8} />
            ) : (
              <CalendarDays className="h-[1.15rem] w-[1.15rem]" strokeWidth={1.8} />
            )}
          </span>
        )}
        <span className="pdp-txt">
          {valueDate && <span className="pdp-sub">{cap(fmt.wd.format(valueDate))}</span>}
          <span className={`pdp-val${valueDate ? "" : " pdp-val--ph"}`}>
            {valueDate ? fmt.long.format(valueDate) : placeholder || title}
          </span>
        </span>
        {withTime && parsed.time && (
          <span className="pdp-chip" aria-hidden="true">
            <Clock className="h-3.5 w-3.5" strokeWidth={2.25} />
            {fmtTime(parsed.time)}
          </span>
        )}
        <ChevronDown className="pdp-chev" aria-hidden="true" />
      </button>

      {clearable && (
        <button type="button" className="pdp-clear" aria-label={L.clear} onClick={() => onChange?.("")}>
          <X className="h-3.5 w-3.5" strokeWidth={2.25} />
        </button>
      )}

      {open && !disabled && host &&
        createPortal(
          <div
            className="pdp-root"
            data-dark={host.dark ? "" : undefined}
            style={host.vars}
            onClick={stop}
            onMouseDown={stop}
            onPointerDown={stop}
            onTouchStart={stop}
          >
            <div className="pdp-backdrop" onClick={closePicker} />
            <div
              ref={dialogRef}
              id={dialogId}
              className={`pdp-card${withTime ? " pdp-card--dt" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-label={title}
              tabIndex={-1}
              onKeyDown={onDialogKeyDown}
            >
              {/* Cabecera de marca: muestra la fecha en vivo */}
              <div className="pdp-hero">
                <div className="pdp-hero-top">
                  <span className="pdp-kicker">{title}</span>
                  <button type="button" className="pdp-x" aria-label={L.close} onClick={closePicker}>
                    <X className="h-4 w-4" strokeWidth={2.25} />
                  </button>
                </div>
                {heroDate ? (
                  <div className="pdp-hero-main" key={formatDateISO(heroDate)}>
                    <b className="pdp-hero-day">{heroDate.getDate()}</b>
                    <span className="pdp-hero-meta">
                      <span className="pdp-hero-wd">{cap(fmt.wd.format(heroDate))}</span>
                      <span className="pdp-hero-my">{heroLabel}</span>
                    </span>
                    {withTime && (
                      <span className="pdp-hero-time" aria-hidden="true">
                        <Clock className="h-3.5 w-3.5" strokeWidth={2.25} />
                        {fmtTime(time)}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="pdp-hero-main pdp-hero-main--empty">
                    <CalendarDays className="h-9 w-9" strokeWidth={1.5} aria-hidden="true" />
                    <span className="pdp-hero-wd">{L.pick}</span>
                  </div>
                )}
              </div>

              <div className={`pdp-body${withTime ? " pdp-body--dt" : ""}`}>
                <div className="pdp-cal">
                {/* Navegación */}
                <div className="pdp-nav">
                  <button type="button" className="pdp-nav-btn" onClick={() => step(-1)} aria-label={view === "months" ? L.prevYear : L.prevMonth}>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="pdp-title"
                    aria-expanded={view === "months"}
                    aria-label={L.chooseMonth}
                    onClick={() => setView((v) => (v === "days" ? "months" : "days"))}
                  >
                    {view === "months" ? year : `${MONTHS[lang][month]} ${year}`}
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button type="button" className="pdp-nav-btn" onClick={() => step(1)} aria-label={view === "months" ? L.nextYear : L.nextMonth}>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {view === "days" && (
                  <div className="pdp-wd" aria-hidden="true">
                    {weekdays.map((w) => (
                      <span key={w}>{w}</span>
                    ))}
                  </div>
                )}

                <div className="pdp-stage">
                  <div className="pdp-pane" key={`${view}-${year}-${month}`} data-dir={dir}>
                    {view === "months" ? (
                      <div className="pdp-months">
                        {MONTHS[lang].map((name, i) => {
                          const isSel = selected && selected.getMonth() === i && selected.getFullYear() === year;
                          const isCur = today.getMonth() === i && today.getFullYear() === year;
                          return (
                            <button
                              key={name}
                              type="button"
                              tabIndex={-1}
                              aria-current={i === month ? "true" : undefined}
                              className={`pdp-mon${isSel ? " pdp-mon--sel" : isCur ? " pdp-mon--cur" : ""}${i === month ? " pdp-mon--view" : ""}`}
                              onClick={() => pickMonth(i)}
                            >
                              {name.slice(0, 3)}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="pdp-weeks" role="grid" aria-label={`${MONTHS[lang][month]} ${year}`} onPointerLeave={() => setHover(null)}>
                        {daysInView.map((week, w) => (
                          <div key={w} className="pdp-week" role="row">
                            {week.map(({ date, currentMonth }) => {
                              const sel = isSameDay(date, selected);
                              const tdy = isSameDay(date, today);
                              return (
                                <div key={date.getTime()} role="gridcell" aria-selected={sel} className="pdp-cell">
                                  <button
                                    type="button"
                                    tabIndex={-1}
                                    aria-current={tdy ? "date" : undefined}
                                    aria-label={`${tdy ? `${L.today}, ` : ""}${sel ? `${L.selected}, ` : ""}${fmt.long.format(date)}`}
                                    className={`pdp-day${sel ? " pdp-day--sel" : ""}${tdy ? " pdp-day--today" : ""}${currentMonth ? "" : " pdp-day--out"}`}
                                    onClick={() => pickDay(date)}
                                    onPointerEnter={() => setHover(date)}
                                  >
                                    {date.getDate()}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                </div>
                {withTime && (
                  <TimePanel L={L} time={time} setTime={setTime} use12={use12} step={minStep} col={col} setCol={setCol} fmtTime={fmtTime} />
                )}
              </div>

              {/* Acciones */}
              <div className="pdp-foot">
                <button type="button" className="pdp-btn pdp-btn--soft" onClick={() => (withTime ? commit(today, nowTime(minStep)) : commit(today))}>
                  {withTime ? <Clock className="h-4 w-4" strokeWidth={2} /> : <CalendarCheck className="h-4 w-4" strokeWidth={2} />} {withTime ? L.now : L.today}
                </button>
                <div className="pdp-foot-end">
                  <button type="button" className="pdp-btn pdp-btn--ghost" onClick={closePicker}>
                    {L.cancel}
                  </button>
                  <button type="button" className="pdp-btn pdp-btn--primary" disabled={!canConfirm} onClick={() => canConfirm && commit(selected)}>
                    {L.apply}
                  </button>
                </div>
              </div>

              <span className="pdp-sr" aria-live="polite">
                {selected ? `${fmt.full.format(selected)}${withTime ? `, ${fmtTime(time)}` : ""}` : ""}
              </span>
            </div>
          </div>,
          host.target
        )}
    </div>
  );
}

/* ─────────────────────────────── Selector de hora ─────────────────────────────── */

/* Alto de cada fila de la rueda en px. Debe coincidir con --pdp-wi del CSS: el desplazamiento
   se calcula como índice × alto, así que no puede ir en rem (dependería del tamaño de fuente). */
const WHEEL_ITEM = 40;

/**
 * Rueda vertical con imán. Se elige con clic, con el desplazamiento (al parar se toma la
 * fila centrada) o con el teclado. Para lectores de pantalla es un único spinbutton; las
 * filas son decorativas (aria-hidden) y solo atienden al puntero.
 */
function Wheel({ items, value, onSelect, format, label, onActive }) {
  const ref = useRef(null);
  const timer = useRef(0);
  const settle = useRef(0);
  const prog = useRef(false); // true mientras el scroll lo mueve el código, no la persona
  const latest = useRef({ items, value, onSelect });
  useLayoutEffect(() => {
    latest.current = { items, value, onSelect };
  });

  const idx = Math.max(0, items.indexOf(value));

  const go = useCallback((i, smooth) => {
    const el = ref.current;
    if (!el) return;
    prog.current = true;
    window.clearTimeout(settle.current);
    el.scrollTo({ top: i * WHEEL_ITEM, behavior: smooth ? "smooth" : "auto" });
    settle.current = window.setTimeout(() => {
      prog.current = false;
    }, smooth ? 450 : 60);
  }, []);

  // Al montar, la rueda aparece ya colocada en su valor (sin animar desde arriba)
  useLayoutEffect(() => {
    const { items: its, value: v } = latest.current;
    go(Math.max(0, its.indexOf(v)), false);
  }, [go]);

  useEffect(() => {
    const el = ref.current;
    if (el && Math.abs(el.scrollTop - idx * WHEEL_ITEM) > 2) go(idx, true);
  }, [idx, go]);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(settle.current);
    },
    []
  );

  const onScroll = () => {
    if (prog.current) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const { items: its, value: v, onSelect: sel } = latest.current;
      const i = Math.min(its.length - 1, Math.max(0, Math.round(el.scrollTop / WHEEL_ITEM)));
      if (its[i] !== v) sel(its[i]);
    }, 110);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      // Izquierda/derecha saltan entre horas y minutos; nunca deben mover el día del calendario
      e.preventDefault();
      e.stopPropagation();
      const ws = [...e.currentTarget.parentElement.querySelectorAll(".pdp-wheel")];
      ws[ws.indexOf(e.currentTarget) + (e.key === "ArrowRight" ? 1 : -1)]?.focus();
      return;
    }
    const d = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
    let i = idx;
    if (d) i = Math.min(items.length - 1, Math.max(0, idx + d));
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = items.length - 1;
    else return;
    e.preventDefault();
    e.stopPropagation();
    if (items[i] !== value) onSelect(items[i]);
  };

  return (
    <div
      ref={ref}
      className="pdp-wheel"
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={items[0]}
      aria-valuemax={items[items.length - 1]}
      aria-valuenow={value}
      aria-valuetext={format(value)}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      onFocus={onActive}
      onPointerDown={onActive}
    >
      {items.map((v, i) => (
        <div key={v} className="pdp-wi" data-d={Math.min(3, Math.abs(i - idx))} aria-hidden="true" onClick={() => onSelect(v)}>
          {format(v)}
        </div>
      ))}
    </div>
  );
}

const PRESETS = [
  { h: 9, m: 0 },
  { h: 12, m: 0 },
  { h: 15, m: 0 },
  { h: 18, m: 0 },
];

function TimePanel({ L, time, setTime, use12, step, col, setCol, fmtTime }) {
  const pm = time.h >= 12;
  const hourItems = useMemo(() => Array.from({ length: use12 ? 12 : 24 }, (_, i) => (use12 ? i + 1 : i)), [use12]);
  const minItems = useMemo(() => Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step), [step]);
  const hourShown = use12 ? time.h % 12 || 12 : time.h;

  const setHour = (v) => setTime((t) => ({ ...t, h: use12 ? (v % 12) + (t.h >= 12 ? 12 : 0) : v }));
  const setMin = (v) => setTime((t) => ({ ...t, m: v }));
  const setPeriod = (isPm) => setTime((t) => ({ ...t, h: (t.h % 12) + (isPm ? 12 : 0) }));

  return (
    <section className="pdp-time" aria-label={L.tabTime}>
      <div className="pdp-time-h">
        <span className="pdp-time-t">
          <Clock className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" /> {L.tabTime}
        </span>
        {use12 && (
          <div className="pdp-ampm" role="group" aria-label={L.period} data-pm={pm || undefined}>
            <span className="pdp-ampm-ind" aria-hidden="true" />
            <button type="button" aria-pressed={!pm} onClick={() => setPeriod(false)}>AM</button>
            <button type="button" aria-pressed={pm} onClick={() => setPeriod(true)}>PM</button>
          </div>
        )}
      </div>

      <div className="pdp-clock" aria-hidden="true">
        <div className="pdp-digits">
          <b key={`h${hourShown}`} data-active={col === "h" || undefined}>{pad2(hourShown)}</b>
          <i className="pdp-colon">:</i>
          <b key={`m${time.m}`} data-active={col === "m" || undefined}>{pad2(time.m)}</b>
        </div>
      </div>

      <div className="pdp-wheels">
        <Wheel label={L.hours} items={hourItems} value={hourShown} onSelect={setHour} format={use12 ? String : pad2} onActive={() => setCol("h")} />
        <i className="pdp-wheels-sep" aria-hidden="true">:</i>
        <Wheel label={L.minutes} items={minItems} value={time.m} onSelect={setMin} format={pad2} onActive={() => setCol("m")} />
      </div>

      <div className="pdp-presets" role="group" aria-label={L.quickTimes}>
        {PRESETS.map((p) => {
          const on = p.h === time.h && p.m === time.m;
          return (
            <button key={p.h} type="button" className={`pdp-preset${on ? " pdp-preset--on" : ""}`} aria-pressed={on} onClick={() => setTime(p)}>
              {fmtTime(p)}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* ─────────────────────────────────────── CSS ─────────────────────────────────────── */

const PDP_CSS = `
.pdp-wrap,.pdp-root{--pdp-b5:var(--color-brand-500,#6366f1);--pdp-b6:var(--color-brand-600,#4f46e5);--pdp-b7:var(--color-brand-700,#4338ca);--pdp-on:var(--color-on-brand-600,#fff);--pdp-danger:var(--color-danger,#ef4444);--pdp-ease:cubic-bezier(.22,1,.36,1);--pdp-spring:cubic-bezier(.34,1.56,.64,1);--pdp-disp:var(--font-display,inherit)}
.pdp-wrap *,.pdp-root *{box-sizing:border-box}
:where(.pdp-wrap,.pdp-root) button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
:where(.pdp-wrap,.pdp-root) button:disabled{cursor:not-allowed}

/* ── Campo ── */
.pdp-wrap{position:relative;width:100%}
.pdp-trigger{display:flex;align-items:center;gap:.8rem;width:100%;min-height:3.5rem;padding:.55rem 3rem .55rem .6rem;border-radius:1.2rem;text-align:left;
background:linear-gradient(180deg,color-mix(in oklab,currentColor 7%,transparent),color-mix(in oklab,currentColor 3%,transparent));
box-shadow:inset 0 0 0 1px color-mix(in oklab,currentColor 14%,transparent),inset 0 1px 0 rgba(255,255,255,.28),0 14px 30px -24px color-mix(in oklab,currentColor 55%,transparent);
-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);transition:box-shadow .3s var(--pdp-ease),transform .3s var(--pdp-ease)}
.pdp-trigger--clr{padding-right:5rem}
.pdp-trigger:hover:not(:disabled){box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--pdp-b5) 55%,transparent),inset 0 1px 0 rgba(255,255,255,.28),0 16px 34px -22px color-mix(in oklab,var(--pdp-b5) 60%,transparent)}
.pdp-trigger:focus-visible,.pdp-trigger[aria-expanded="true"]{outline:0;box-shadow:inset 0 0 0 1.5px var(--pdp-b5),0 0 0 4px color-mix(in oklab,var(--pdp-b5) 22%,transparent),0 16px 34px -20px color-mix(in oklab,var(--pdp-b5) 70%,transparent)}
.pdp-trigger:active:not(:disabled){transform:scale(.995)}
.pdp-wrap[data-error] .pdp-trigger{box-shadow:inset 0 0 0 1.5px var(--pdp-danger),0 0 0 4px color-mix(in oklab,var(--pdp-danger) 16%,transparent)}
.pdp-trigger:disabled{opacity:.5;filter:saturate(.6)}
.pdp-tile{flex:none;display:grid;grid-template-rows:auto 1fr;width:2.5rem;height:2.5rem;overflow:hidden;border-radius:.8rem;background:color-mix(in oklab,var(--pdp-b5) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--pdp-b5) 30%,transparent)}
.pdp-tile--empty{place-items:center;color:color-mix(in oklab,var(--pdp-b5) 75%,currentColor)}
.pdp-tile-mon{padding:.12rem 0;text-align:center;font-size:.55rem;font-weight:800;line-height:1.2;letter-spacing:.09em;text-transform:uppercase;color:var(--pdp-on);background:linear-gradient(135deg,var(--pdp-b5),var(--pdp-b7))}
.pdp-tile-day{display:grid;place-items:center;font-family:var(--pdp-disp);font-size:1.05rem;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.pdp-txt{display:flex;flex-direction:column;min-width:0;line-height:1.25}
.pdp-sub{font-size:.66rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.55}
.pdp-val{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:.95rem;font-weight:600;letter-spacing:-.01em}
.pdp-val--ph{font-weight:500;opacity:.55}
.pdp-chev{position:absolute;right:1.05rem;top:50%;width:1.1rem;height:1.1rem;margin-top:-.55rem;opacity:.55;pointer-events:none;transition:transform .35s var(--pdp-spring)}
.pdp-trigger[aria-expanded="true"] .pdp-chev{transform:rotate(180deg);opacity:.9}
.pdp-clear{position:absolute;right:2.7rem;top:50%;display:grid;place-items:center;width:1.7rem;height:1.7rem;margin-top:-.85rem;border-radius:999px;background:color-mix(in oklab,currentColor 9%,transparent);opacity:.75;transition:opacity .2s,background-color .2s,transform .25s var(--pdp-spring)}
.pdp-clear:hover{opacity:1;background:color-mix(in oklab,var(--pdp-danger) 22%,transparent);transform:scale(1.1)}
.pdp-clear:focus-visible{outline:2px solid var(--pdp-b5);outline-offset:2px}

/* ── Calendario ── */
.pdp-root{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:1rem;font-family:inherit;line-height:1.4;color:var(--color-ink,#0f172a);--pdp-surface:rgba(255,255,255,.88);--pdp-line:rgba(15,23,42,.09)}
.pdp-root[data-dark]{color:#f1f5f9;--pdp-surface:rgba(12,17,32,.88);--pdp-line:rgba(255,255,255,.1)}
.pdp-backdrop{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 35%,rgba(15,23,42,.38),rgba(2,6,23,.72));-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:pdp-fade .3s ease both}
.pdp-card{position:relative;z-index:1;width:min(100%,23.5rem);max-height:calc(100dvh - 2rem);overflow:hidden auto;outline:0;border-radius:1.75rem;background:var(--pdp-surface);-webkit-backdrop-filter:blur(28px) saturate(1.5);backdrop-filter:blur(28px) saturate(1.5);
box-shadow:0 0 0 1px var(--pdp-line),0 44px 90px -34px rgba(2,6,23,.6),0 14px 30px -16px rgba(2,6,23,.3);animation:pdp-card .5s var(--pdp-ease) both}
.pdp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

.pdp-hero{position:relative;overflow:hidden;isolation:isolate;padding:1rem 1.25rem 1.2rem;color:var(--pdp-on);background:linear-gradient(135deg,var(--pdp-b6) 0%,var(--pdp-b5) 55%,var(--pdp-b7) 100%)}
.pdp-hero::before{content:"";position:absolute;z-index:-1;top:-45%;right:-18%;width:17rem;height:17rem;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.38),transparent 65%);animation:pdp-drift 10s ease-in-out infinite alternate}
.pdp-hero::after{content:"";position:absolute;z-index:-1;inset:0;background:radial-gradient(rgba(255,255,255,.2) 1px,transparent 1.5px) 0 0/14px 14px;-webkit-mask-image:linear-gradient(115deg,transparent 25%,#000);mask-image:linear-gradient(115deg,transparent 25%,#000)}
.pdp-hero-top{display:flex;align-items:center;justify-content:space-between}
.pdp-kicker{font-size:.68rem;font-weight:700;letter-spacing:.16em;text-transform:uppercase;opacity:.8}
.pdp-x{display:grid;place-items:center;width:2rem;height:2rem;border-radius:999px;background:rgba(255,255,255,.16);transition:background-color .2s,transform .25s var(--pdp-spring)}
.pdp-x:hover{background:rgba(255,255,255,.28);transform:rotate(90deg)}
.pdp-x:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.pdp-hero-main{display:flex;align-items:center;gap:1rem;min-height:4.6rem;margin-top:.5rem}
.pdp-hero-main--empty{gap:.75rem;opacity:.85}
.pdp-hero-day{font-family:var(--pdp-disp);font-size:4.2rem;font-weight:800;line-height:.9;letter-spacing:-.05em;font-variant-numeric:tabular-nums;animation:pdp-roll .4s var(--pdp-ease) both}
.pdp-hero-meta{display:flex;flex-direction:column;gap:.1rem;animation:pdp-roll .4s .04s var(--pdp-ease) both}
.pdp-hero-wd{font-size:1.15rem;font-weight:700;letter-spacing:-.01em}
.pdp-hero-my{font-size:.85rem;font-weight:500;opacity:.82}

.pdp-body{padding:.9rem 1.1rem .6rem}
.pdp-nav{display:grid;grid-template-columns:2.25rem 1fr 2.25rem;align-items:center;gap:.5rem;margin-bottom:.6rem}
.pdp-nav-btn{display:grid;place-items:center;width:2.25rem;height:2.25rem;border-radius:999px;background:color-mix(in oklab,currentColor 7%,transparent);transition:background-color .2s,transform .25s var(--pdp-spring)}
.pdp-nav-btn:hover{background:color-mix(in oklab,var(--pdp-b5) 20%,transparent);transform:scale(1.08)}
.pdp-nav-btn:active{transform:scale(.92)}
.pdp-title{justify-self:center;display:inline-flex;align-items:center;gap:.35rem;padding:.45rem .8rem;border-radius:999px;font-family:var(--pdp-disp);font-size:1rem;font-weight:700;letter-spacing:-.01em;transition:background-color .2s}
.pdp-title:hover{background:color-mix(in oklab,currentColor 7%,transparent)}
.pdp-title svg{opacity:.6;transition:transform .35s var(--pdp-spring)}
.pdp-title[aria-expanded="true"] svg{transform:rotate(180deg)}
.pdp-nav-btn:focus-visible,.pdp-title:focus-visible,.pdp-btn:focus-visible{outline:2px solid var(--pdp-b5);outline-offset:2px}
.pdp-wd{display:grid;grid-template-columns:repeat(7,1fr);margin-bottom:.15rem}
.pdp-wd span{padding:.35rem 0;text-align:center;font-size:.64rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;opacity:.45}
.pdp-stage{overflow:hidden;min-height:15.5rem}
.pdp-pane{animation:pdp-next .38s var(--pdp-ease) both}
.pdp-pane[data-dir="prev"]{animation-name:pdp-prev}
.pdp-weeks{display:grid;gap:.25rem}
.pdp-week{display:grid;grid-template-columns:repeat(7,1fr);gap:.25rem}
.pdp-cell{display:grid;place-items:center}
.pdp-day{position:relative;display:grid;place-items:center;width:100%;max-width:2.75rem;aspect-ratio:1;border-radius:999px;font-size:.9rem;font-weight:600;font-variant-numeric:tabular-nums;transition:background-color .2s,transform .3s var(--pdp-spring),box-shadow .3s,color .2s}
.pdp-day:hover:not(:disabled){background:color-mix(in oklab,var(--pdp-b5) 16%,transparent);transform:translateY(-1px) scale(1.08)}
.pdp-day:active:not(:disabled){transform:scale(.92)}
.pdp-day--out{opacity:.25}
.pdp-day--today{box-shadow:inset 0 0 0 1.5px color-mix(in oklab,var(--pdp-b5) 70%,transparent);color:color-mix(in oklab,var(--pdp-b5) 70%,currentColor)}
.pdp-day--today::after{content:"";position:absolute;bottom:.3rem;width:.2rem;height:.2rem;border-radius:50%;background:currentColor}
.pdp-day--sel,.pdp-day--sel:hover:not(:disabled){color:var(--pdp-on);background:linear-gradient(145deg,var(--pdp-b5),var(--pdp-b7));box-shadow:0 10px 22px -8px color-mix(in oklab,var(--pdp-b6) 75%,transparent),inset 0 1px 0 rgba(255,255,255,.35);animation:pdp-pop .45s var(--pdp-spring) both}
.pdp-day--sel::after{background:var(--pdp-on)}
.pdp-months{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(4,1fr);gap:.5rem;min-height:15.25rem;padding-top:.5rem}
.pdp-mon{border-radius:1rem;font-size:.92rem;font-weight:650;transition:background-color .2s,transform .3s var(--pdp-spring),box-shadow .3s}
.pdp-mon:hover{background:color-mix(in oklab,var(--pdp-b5) 16%,transparent);transform:scale(1.05)}
.pdp-mon--cur{box-shadow:inset 0 0 0 1.5px color-mix(in oklab,var(--pdp-b5) 70%,transparent)}
.pdp-mon--view:not(.pdp-mon--sel){background:color-mix(in oklab,var(--pdp-b5) 12%,transparent)}
.pdp-mon--sel,.pdp-mon--sel:hover{color:var(--pdp-on);background:linear-gradient(145deg,var(--pdp-b5),var(--pdp-b7));box-shadow:0 10px 22px -8px color-mix(in oklab,var(--pdp-b6) 75%,transparent)}

.pdp-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem;padding:.8rem 1.1rem 1.1rem;border-top:1px solid var(--pdp-line)}
.pdp-foot-end{display:flex;gap:.5rem}
.pdp-btn{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;height:2.6rem;padding:0 1.05rem;border-radius:.95rem;font-size:.875rem;font-weight:650;transition:background-color .2s,box-shadow .25s,transform .25s var(--pdp-spring),opacity .2s}
.pdp-btn:active:not(:disabled){transform:scale(.95)}
.pdp-btn--ghost{background:color-mix(in oklab,currentColor 7%,transparent)}
.pdp-btn--ghost:hover{background:color-mix(in oklab,currentColor 13%,transparent)}
.pdp-btn--soft{color:color-mix(in oklab,var(--pdp-b5) 70%,currentColor);background:color-mix(in oklab,var(--pdp-b5) 13%,transparent)}
.pdp-btn--soft:hover{background:color-mix(in oklab,var(--pdp-b5) 22%,transparent)}
.pdp-btn--primary{color:var(--pdp-on);background:linear-gradient(135deg,var(--pdp-b5),var(--pdp-b7));box-shadow:0 12px 24px -10px color-mix(in oklab,var(--pdp-b6) 80%,transparent),inset 0 1px 0 rgba(255,255,255,.3)}
.pdp-btn--primary:hover:not(:disabled){box-shadow:0 16px 30px -10px color-mix(in oklab,var(--pdp-b6) 95%,transparent),inset 0 1px 0 rgba(255,255,255,.3);transform:translateY(-1px)}
.pdp-btn--primary:disabled{opacity:.5;box-shadow:none}

/* ── Hora ── */
.pdp-root{--pdp-wi:40px;--pdp-rows:5;--pdp-pad:2}
.pdp-chip{flex:none;margin-left:auto;display:inline-flex;align-items:center;gap:.3rem;padding:.3rem .6rem;border-radius:999px;font-size:.78rem;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;color:color-mix(in oklab,var(--pdp-b5) 70%,currentColor);background:color-mix(in oklab,var(--pdp-b5) 13%,transparent);box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--pdp-b5) 28%,transparent)}
.pdp-hero-meta{min-width:0}
.pdp-hero-time{flex:none;margin-left:auto;display:inline-flex;align-items:center;gap:.4rem;padding:.45rem .75rem;border-radius:999px;font-size:.85rem;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap;background:rgba(255,255,255,.18);box-shadow:inset 0 0 0 1px rgba(255,255,255,.28);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:pdp-roll .4s .08s var(--pdp-ease) both;transition:background-color .2s,transform .25s var(--pdp-spring)}


.pdp-digits{display:flex;align-items:center;gap:.2rem;font-family:var(--pdp-disp);font-size:2.7rem;font-weight:800;line-height:1;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.pdp-digits b{padding:.08em .2em;border-radius:.4em;opacity:.42;animation:pdp-roll .35s var(--pdp-ease) both;transition:opacity .25s,background-color .25s,box-shadow .25s}
.pdp-digits b[data-active]{opacity:1;background:color-mix(in oklab,var(--pdp-b5) 14%,transparent);box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--pdp-b5) 34%,transparent)}
.pdp-colon{font-style:normal;animation:pdp-blink 1.6s ease-in-out infinite}

.pdp-wheels{position:relative;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:.25rem;height:calc(var(--pdp-wi)*var(--pdp-rows));margin-top:.6rem;padding:0 .5rem}
.pdp-wheels::before{content:"";position:absolute;left:.25rem;right:.25rem;top:50%;height:var(--pdp-wi);transform:translateY(-50%);border-radius:1rem;pointer-events:none;background:linear-gradient(135deg,color-mix(in oklab,var(--pdp-b5) 20%,transparent),color-mix(in oklab,var(--pdp-b5) 8%,transparent));box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--pdp-b5) 38%,transparent),0 10px 26px -14px color-mix(in oklab,var(--pdp-b6) 70%,transparent);transition:box-shadow .25s}
.pdp-wheels:has(.pdp-wheel:focus-visible)::before{box-shadow:inset 0 0 0 2px var(--pdp-b5),0 0 0 4px color-mix(in oklab,var(--pdp-b5) 20%,transparent)}
.pdp-wheels-sep{position:relative;z-index:1;font-style:normal;font-family:var(--pdp-disp);font-size:1.5rem;font-weight:800;opacity:.5}
.pdp-wheel{position:relative;z-index:1;height:100%;overflow-y:auto;overscroll-behavior:contain;scroll-snap-type:y mandatory;padding-block:calc(var(--pdp-wi)*var(--pdp-pad));scrollbar-width:none;outline:0;-webkit-mask-image:linear-gradient(180deg,transparent,#000 30%,#000 70%,transparent);mask-image:linear-gradient(180deg,transparent,#000 30%,#000 70%,transparent)}
.pdp-wheel::-webkit-scrollbar{display:none}
.pdp-wi{height:var(--pdp-wi);display:grid;place-items:center;scroll-snap-align:center;scroll-snap-stop:always;font-family:var(--pdp-disp);font-size:1.1rem;font-weight:600;font-variant-numeric:tabular-nums;cursor:pointer;opacity:.25;transition:opacity .25s,font-size .25s,color .2s}
.pdp-wi[data-d="0"]{opacity:1;font-size:1.5rem;font-weight:800;color:color-mix(in oklab,var(--pdp-b5) 55%,currentColor)}
.pdp-wi[data-d="1"]{opacity:.55}
.pdp-wi[data-d="2"]{opacity:.34}
.pdp-presets{display:flex;flex-wrap:wrap;justify-content:center;gap:.4rem;margin-top:.7rem}
.pdp-preset{padding:.42rem .85rem;border-radius:999px;font-size:.78rem;font-weight:700;font-variant-numeric:tabular-nums;background:color-mix(in oklab,currentColor 7%,transparent);transition:background-color .2s,transform .25s var(--pdp-spring),box-shadow .25s}
.pdp-preset:hover{background:color-mix(in oklab,var(--pdp-b5) 18%,transparent);transform:translateY(-1px)}
.pdp-preset:active{transform:scale(.95)}
.pdp-preset--on,.pdp-preset--on:hover{color:var(--pdp-on);background:linear-gradient(145deg,var(--pdp-b5),var(--pdp-b7));box-shadow:0 10px 20px -10px color-mix(in oklab,var(--pdp-b6) 80%,transparent),inset 0 1px 0 rgba(255,255,255,.3)}
@keyframes pdp-blink{0%,100%{opacity:.6}50%{opacity:.15}}

.pdp-preset:focus-visible,.pdp-ampm button:focus-visible{outline:2px solid var(--pdp-b5);outline-offset:2px}
.pdp-card--dt{width:min(100%,41rem)}
.pdp-body--dt{display:grid;grid-template-columns:minmax(0,21.3rem) minmax(0,1fr);gap:1.1rem;align-items:stretch}
.pdp-time{display:flex;flex-direction:column;min-width:0;padding:.1rem 0 .3rem 1.1rem;border-left:1px solid var(--pdp-line);animation:pdp-roll .45s .1s var(--pdp-ease) both}
.pdp-time-h{display:flex;align-items:center;justify-content:space-between;gap:.5rem;min-height:2.2rem}
.pdp-time-t{display:inline-flex;align-items:center;gap:.45rem;font-size:.72rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:color-mix(in oklab,var(--pdp-b5) 70%,currentColor)}
.pdp-clock{display:flex;align-items:center;justify-content:center;min-height:3.4rem}
.pdp-ampm{position:relative;display:grid;grid-template-columns:1fr 1fr;width:6.2rem;height:2.1rem;padding:.2rem;border-radius:999px;background:color-mix(in oklab,currentColor 7%,transparent);box-shadow:inset 0 0 0 1px color-mix(in oklab,currentColor 10%,transparent)}
.pdp-ampm-ind{position:absolute;left:.2rem;top:.2rem;bottom:.2rem;width:calc(50% - .2rem);border-radius:999px;background:linear-gradient(145deg,var(--pdp-b5),var(--pdp-b7));box-shadow:0 8px 18px -8px color-mix(in oklab,var(--pdp-b6) 80%,transparent),inset 0 1px 0 rgba(255,255,255,.3);transition:transform .45s var(--pdp-spring)}
.pdp-ampm[data-pm] .pdp-ampm-ind{transform:translateX(100%)}
.pdp-ampm button{position:relative;z-index:1;border-radius:999px;font-size:.7rem;font-weight:800;letter-spacing:.06em;opacity:.6;transition:color .25s,opacity .25s}
.pdp-ampm button[aria-pressed="true"]{color:var(--pdp-on);opacity:1}
.pdp-wheels{margin-top:.4rem;margin-bottom:auto}
.pdp-presets{margin-top:.8rem;gap:.3rem}
.pdp-presets .pdp-preset{padding:.4rem .5rem}
@media (max-width:700px){
.pdp-card--dt{width:min(100%,26rem)}
.pdp-body--dt{grid-template-columns:minmax(0,1fr);gap:.4rem}
.pdp-time{padding:.9rem 0 .3rem;border-left:0;border-top:1px solid var(--pdp-line)}
.pdp-root{--pdp-rows:3;--pdp-pad:1}
.pdp-clock{display:none}
.pdp-wheels{margin-top:.2rem}
}
@media (max-width:560px){
.pdp-root{align-items:end;padding:0}
.pdp-card{width:100%;max-height:94dvh;border-radius:1.75rem 1.75rem 0 0;animation-name:pdp-sheet}
.pdp-foot{position:sticky;bottom:0;z-index:2;padding-bottom:max(1.1rem,env(safe-area-inset-bottom));background:var(--pdp-surface);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
}
@keyframes pdp-fade{from{opacity:0}to{opacity:1}}
@keyframes pdp-card{from{opacity:0;transform:translateY(16px) scale(.96)}to{opacity:1;transform:none}}
@keyframes pdp-sheet{from{transform:translateY(100%)}to{transform:none}}
@keyframes pdp-next{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:none}}
@keyframes pdp-prev{from{opacity:0;transform:translateX(-20px)}to{opacity:1;transform:none}}
@keyframes pdp-pop{0%{transform:scale(.6)}60%{transform:scale(1.12)}100%{transform:scale(1)}}
@keyframes pdp-roll{from{opacity:0;transform:translateY(.5em)}to{opacity:1;transform:none}}
@keyframes pdp-drift{from{transform:translate(0,0)}to{transform:translate(-2.5rem,2rem)}}
@media (prefers-reduced-motion:reduce){
.pdp-wrap *,.pdp-root,.pdp-root *{animation:none!important;transition-duration:.01ms!important}
}
`;
