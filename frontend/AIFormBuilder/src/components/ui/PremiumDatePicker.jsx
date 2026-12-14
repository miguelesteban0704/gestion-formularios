import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarCheck, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";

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
 * Contrato de datos (sin cambios para FieldRenderer):
 *   - value: string "YYYY-MM-DD"   - onChange(value: string)   - language: "es" | "en"
 * Props opcionales nuevas: `id`.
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

const STYLE_ID = "pdp-styles-v1";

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
}) {
  const lang = LABELS[language] ? language : "es";
  const L = LABELS[lang];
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

  const valueDate = useMemo(() => parseISODate(value), [value]);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState("days"); // "days" | "months"
  const [dir, setDir] = useState("next");
  const [viewDate, setViewDate] = useState(() => monthStart(valueDate || new Date()));
  const [selected, setSelected] = useState(valueDate);
  const [hover, setHover] = useState(null);
  const [host, setHost] = useState(null);

  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const dialogRef = useRef(null);

  useLayoutEffect(() => ensureStyles(wrapRef.current), []);

  // Sincroniza vista y selección con el valor entrante
  useEffect(() => {
    setSelected(valueDate);
    if (valueDate) setViewDate(monthStart(valueDate));
  }, [valueDate]);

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
    setOpen(true);
  };
  const closePicker = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };
  const commit = (d) => {
    setSelected(d);
    onChange?.(formatDateISO(d));
    closePicker();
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
        aria-label={valueDate ? `${L.title}: ${fmt.long.format(valueDate)}` : L.title}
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
            <CalendarDays className="h-[1.15rem] w-[1.15rem]" strokeWidth={1.8} />
          </span>
        )}
        <span className="pdp-txt">
          {valueDate && <span className="pdp-sub">{cap(fmt.wd.format(valueDate))}</span>}
          <span className={`pdp-val${valueDate ? "" : " pdp-val--ph"}`}>
            {valueDate ? fmt.long.format(valueDate) : placeholder || L.title}
          </span>
        </span>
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
              className="pdp-card"
              role="dialog"
              aria-modal="true"
              aria-label={L.title}
              tabIndex={-1}
              onKeyDown={onDialogKeyDown}
            >
              {/* Cabecera de marca: muestra la fecha en vivo */}
              <div className="pdp-hero">
                <div className="pdp-hero-top">
                  <span className="pdp-kicker">{L.title}</span>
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
                  </div>
                ) : (
                  <div className="pdp-hero-main pdp-hero-main--empty">
                    <CalendarDays className="h-9 w-9" strokeWidth={1.5} aria-hidden="true" />
                    <span className="pdp-hero-wd">{L.pick}</span>
                  </div>
                )}
              </div>

              <div className="pdp-body">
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
                                    disabled={!currentMonth}
                                    aria-current={tdy ? "date" : undefined}
                                    aria-label={`${tdy ? `${L.today}, ` : ""}${sel ? `${L.selected}, ` : ""}${fmt.long.format(date)}`}
                                    className={`pdp-day${sel ? " pdp-day--sel" : ""}${tdy ? " pdp-day--today" : ""}${currentMonth ? "" : " pdp-day--out"}`}
                                    onClick={() => commit(date)}
                                    onPointerEnter={() => currentMonth && setHover(date)}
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

              {/* Acciones */}
              <div className="pdp-foot">
                <button type="button" className="pdp-btn pdp-btn--soft" onClick={() => commit(today)}>
                  <CalendarCheck className="h-4 w-4" strokeWidth={2} /> {L.today}
                </button>
                <div className="pdp-foot-end">
                  <button type="button" className="pdp-btn pdp-btn--ghost" onClick={closePicker}>
                    {L.cancel}
                  </button>
                  <button type="button" className="pdp-btn pdp-btn--primary" disabled={!selected} onClick={() => selected && commit(selected)}>
                    {L.apply}
                  </button>
                </div>
              </div>

              <span className="pdp-sr" aria-live="polite">
                {selected ? fmt.full.format(selected) : ""}
              </span>
            </div>
          </div>,
          host.target
        )}
    </div>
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

@media (max-width:560px){
.pdp-root{align-items:end;padding:0}
.pdp-card{width:100%;max-height:94dvh;border-radius:1.75rem 1.75rem 0 0;animation-name:pdp-sheet}
.pdp-foot{padding-bottom:max(1.1rem,env(safe-area-inset-bottom))}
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
