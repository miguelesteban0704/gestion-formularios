import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Inbox as InboxIcon,
  Search,
  Calendar,
  Clock,
  Monitor,
  ExternalLink,
  ShieldCheck,
  Copy,
  Check,
  Mail,
  Phone,
  Hash,
  SlidersHorizontal,
  Loader2,
  X,
  ChevronRight,
} from "lucide-react";
import { insightsApi } from "../services/index.js";
import { useRealtimeStats } from "../hooks/useRealtimeStats.js";
import { BlackTip } from "../components/ui/BlackTip.jsx";
import { useDebounce } from "../hooks/useDebounce.js";
import { RespondentCard } from "../components/responses/RespondentCard.jsx";
import { cn, formatDate, formatDuration, initials } from "../lib/utils.js";
import { useTheme } from "../hooks/useTheme.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { responsesPath } from "../lib/routes.js";
import { localizedStoredLabel, yesNoDisplay } from "../lib/i18n.js";
// El cristal del drawer (`.drawer-shell`) vivía en crystal.css, importado por
// Drawer.jsx; al integrarlo aquí, la página lo importa directamente.
import "../components/ui/crystal.css";
import "./inbox.css";

export default function Inbox({ formId: fixedFormId = null, embedded = false }) {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounce(searchInput, 300);
  const [formFilter, setFormFilter] = useState(fixedFormId || "all");
  const [active, setActive] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // En vivo: una respuesta nueva recarga la bandeja (con la búsqueda actual)
  // sin recargar la página. Incluye fallback/resync del hook.
  useRealtimeStats({
    enabled: isAuthenticated,
    onStatsUpdated: () => setRefreshTick((n) => n + 1),
  });

  useEffect(() => {
    if (authLoading) {
      setLoading(true);
      return;
    }
    if (!isAuthenticated) {
      setResponses([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    insightsApi
      .inbox({ search, formId: fixedFormId || undefined })
      .then((d) => setResponses(d.responses))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [search, isAuthenticated, authLoading, refreshTick, fixedFormId]);

  // Limpieza inmediata al cerrar sesión
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setResponses([]);
      setLoading(false);
    }
  }, [isAuthenticated, authLoading]);

  const forms = useMemo(() => {
    const map = new Map();
    responses.forEach((r) => map.set(r.formId, { id: r.formId, title: r.formTitle, color: r.formColor }));
    return [...map.values()];
  }, [responses]);

  const showFormFilter = !fixedFormId;
  const effectiveFilter = fixedFormId || formFilter;

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = effectiveFilter === "all" ? responses : responses.filter((r) => r.formId === effectiveFilter);
    if (!needle) return list;
    return list.filter((r) => {
      const identity = [
        r.respondentName,
        r.respondentEmail,
        r.respondentUsername,
        r.formTitle,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (identity.includes(needle)) return true;
      return r.answers.some((a) => {
        const label = String(a.label ?? "").toLowerCase();
        if (label.includes(needle)) return true;
        /* Texto visible de la respuesta (con la definición que trae la propia
           respuesta): buscar «De acuerdo» o el texto de una afirmación debe
           encontrar la matriz, no solo su valor crudo. */
        const val = answerDisplay(a, t, a, language);
        if (val.toLowerCase().includes(needle)) return true;
        if (a.otherText && a.otherText.toLowerCase().includes(needle)) return true;
        return false;
      });
    });
  }, [responses, effectiveFilter, search, t, language]);

  const primaryAnswer = (r) => {
    const named = r.answers.find((a) => a.type === "short_text" && a.value);
    const emailed = r.answers.find((a) => a.type === "email" && a.value);
    // Si la respuesta pasó por el IDP (formulario privado), la identidad
    // verificada manda sobre lo que el encuestado escribiera en los campos.
    const idp = !r.isAnonymous && r.respondentSub;
    const name = (idp && r.respondentName) || named?.value || t("anonymous");
    const email = (idp && r.respondentEmail) || emailed?.value || "";
    /* La respuesta enriquecida trae su propia definición (options/likertColumns
       del backend), así que se pasa a sí misma como pregunta: sin eso, una
       matriz se leía como «opt_…: 3» en la tarjeta. Los saltos de la matriz se
       aplanan a «; » para el extracto de una línea. */
    const snippet = r.answers
      .filter((a) => !["short_text", "email"].includes(a.type))
      .map((a) => answerDisplay(a, t, a, language).replace(/\n/g, "; "))
      .filter(Boolean)
      .join(" · ");
    return { name: String(name), email: String(email), snippet: String(snippet).slice(0, 90) };
  };

  // Respuestas agrupadas por día (la lista llega ordenada por fecha).
  const groups = useMemo(() => {
    const out = [];
    let n = 0;
    shown.forEach((r) => {
      const label = dayLabel(r.submittedAt, language);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(r);
      else out.push({ label, items: [r], offset: n });
      n += 1;
    });
    return out;
  }, [shown, language]);

  return (
    <div className={cn("mx-auto", embedded ? "max-w-7xl" : "ix-page max-w-6xl px-5 py-9 sm:px-8 lg:px-10")}>
      {!embedded && (
        <PageHeader
          icon={InboxIcon}
          title={t("inbox")}
          subtitle={t("recentResponses")}
          right={!loading && <span className="ix-count" aria-hidden="true">{shown.length}</span>}
        />
      )}

      <div className={cn("ix-toolbar", embedded && "mt-0") } style={embedded ? { marginTop: 0 } : undefined}>
        {showFormFilter ? (
          <div className="ix-filters" role="group">
            <FilterChip active={formFilter === "all"} onClick={() => setFormFilter("all")}>
              {t("allFormsFilter")}
            </FilterChip>
            {forms.map((f) => (
              <FilterChip key={f.id} active={formFilter === f.id} onClick={() => setFormFilter(f.id)} color={f.color}>
                {f.title || t("untitledForm")}
              </FilterChip>
            ))}
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 self-center">
            <span className="text-sm font-semibold text-fg">{t("responses")}</span>
            <span className="inline-flex min-w-[1.75rem] items-center justify-center rounded-full border border-default bg-surface-2 px-2 py-0.5 text-xs font-semibold tabular-nums text-muted">
              {loading ? "..." : shown.length}
            </span>
          </div>
        )}
        <div className="ix-search" style={embedded ? { width: "min(100%, 24rem)" } : undefined}>
          <Search className="ix-search-ico" aria-hidden="true" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t("searchResponses")}
            className="h-11 rounded-full pl-10 pr-10"
          />
          {searchInput && (
            <button type="button" className="ix-clear" onClick={() => setSearchInput("")} aria-label={t("close")}>
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div aria-busy={loading}>
        {loading ? (
          <div className="mt-8">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3.5">
                <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
                <Skeleton className="hidden h-3 w-16 sm:block" />
              </div>
            ))}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={InboxIcon}
            title={searchInput ? t("noMatchingResponses") : t("inboxEmpty")}
            description={searchInput ? t("searchFormsHint") : t("responsesWillAppear")}
          />
        ) : (
          groups.map((g) => (
            <section key={`${g.label}-${g.offset}`}>
              <h2 className="ix-day">
                <span>{g.label}</span>
                <span className="ix-day-n">{g.items.length}</span>
              </h2>
              <div>
                {g.items.map((r, i) => {
                  const { name, email, snippet } = primaryAnswer(r);
                  const tone = r.formColor || "var(--ix-primary)";
                  const formTitle = r.formTitle || t("untitledForm");
                  return (
                    <button
                      key={r._id}
                      onClick={() => setActive(r)}
                      onPointerMove={spotlight}
                      className="ix-row"
                      style={{ "--i": g.offset + i, "--rail": tone }}
                    >
                      <span className="ix-rail" style={{ "--rail": tone }} />
                      <span className="ix-avatar" style={{ "--ring": tone }}>
                        <Avatar name={name} color={r.formColor} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="min-w-0 flex-1 truncate font-semibold tracking-[-0.01em] text-fg" title={name}>{name}</p>
                          {!r.isAnonymous && r.respondentSub && (
                            <BlackTip label={t("idpVerified")}>
                              <span role="img" aria-label={t("idpVerified")} className="ix-verified">
                                <ShieldCheck className="h-3 w-3" strokeWidth={2.2} />
                              </span>
                            </BlackTip>
                          )}
                        </div>
                        <p className="ix-line">
                          <span className="ix-form" title={formTitle}>
                            <span className="ix-dot" style={{ background: tone }} />
                            <span className="truncate">{formTitle}</span>
                          </span>
                          <span className="ix-sep" />
                          {email && (
                            <>
                              <span className="ix-mail" title={email}>{email}</span>
                              <span className="ix-sep ix-sep-mail" />
                            </>
                          )}
                          <span className="ix-text" title={snippet || undefined}>{snippet || t("noAnswers")}</span>
                        </p>
                      </div>
                      <TimeBadge date={r.submittedAt} />
                      <ChevronRight className="ix-chev" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Detail drawer */}
      <Drawer
        open={!!active}
        onClose={() => setActive(null)}
        title={active ? primaryAnswer(active).name : t("response")}
        subtitle={active ? active.formTitle || t("untitledForm") : undefined}
        footer={
          active && !fixedFormId && (
            <Button variant="secondary" size="sm" className="w-full" onClick={() => navigate(responsesPath(language, active.formId))}>
              <ExternalLink className="h-4 w-4" /> {t("openInForm")}
            </Button>
          )
        }
      >
        {active && (
          <div className="space-y-6">
            {!active.isAnonymous && active.respondentSub && <RespondentCard response={active} />}
            <div className="grid grid-cols-2 gap-2.5">
              <Meta icon={Calendar} label={t("submitted")} value={formatDate(active.submittedAt)} />
              <Meta icon={Clock} label={t("completion")} value={formatDuration(active.completionTime)} />
              {active.meta?.userAgent && <Meta icon={Monitor} label={t("device")} value={device(active.meta.userAgent, t)} wide />}
            </div>
            <ol className="ix-answers" aria-label={t("answers")}>
              {active.answers.map((a, i) => (
                <AnswerItem key={a.questionId ?? i} index={i} total={active.answers.length} style={{ "--i": i }} question={{ id: a.questionId, label: a.label, type: a.type, options: a.options, likertColumns: a.likertColumns, conditionalOption: a.conditionalOption }} answer={a} />
              ))}
            </ol>
          </div>
        )}
      </Drawer>
    </div>
  );
}

// Foco de luz que sigue al cursor dentro de cada fila. Con movimiento reducido
// no se actualiza (la posición queda en el centro) y el resto va coalescido a
// un único repintado por frame con rAF.
const REDUCED_MOTION = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let spotlightRAF = null;
function spotlight(e) {
  if (REDUCED_MOTION) return;
  const el = e.currentTarget;
  const b = el.getBoundingClientRect();
  if (spotlightRAF) return;
  spotlightRAF = requestAnimationFrame(() => {
    el.style.setProperty("--mx", `${e.clientX - b.left}px`);
    el.style.setProperty("--my", `${e.clientY - b.top}px`);
    spotlightRAF = null;
  });
}

// Etiqueta de día con Intl: «Hoy», «Ayer» o «Martes, 3 de noviembre»
// según el idioma activo (sin añadir claves de traducción).
function dayLabel(date, lang) {
  const d = new Date(date);
  const now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const diff = Math.round((day(now) - day(d)) / 86400000);
  let s;
  try {
    s =
      diff >= 0 && diff < 2
        ? new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(-diff, "day")
        : new Intl.DateTimeFormat(lang, {
            weekday: "long",
            day: "numeric",
            month: "long",
            ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }),
          }).format(d);
  } catch {
    s = d.toLocaleDateString();
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ── Componentes integrados en esta página ──
   Toda la estructura de la Bandeja de entrada vive en este archivo (antes
   repartida en components/ui/, components/responses/ y pages/Insights.jsx),
   con el mismo código y los mismos estilos de los originales. La única
   pieza que NO se integró, a petición expresa, es RespondentCard, que se
   sigue importando arriba. */

// Input (de components/ui/Input.jsx): campo del buscador del toolbar.
const baseField =
  "w-full rounded-xl border border-default bg-surface-2/60 px-3.5 py-2.5 text-sm text-fg placeholder:text-muted/60 transition-all duration-200 " +
  "hover:border-brand-200 focus:outline-none focus:border-brand-400 focus:bg-surface focus:ring-4 focus:ring-brand-500/12 disabled:opacity-60";

const Input = forwardRef(function Input({ className, invalid, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(baseField, invalid && "border-red-400 focus:ring-red-500/10", className)}
      {...props}
    />
  );
});

// Avatar (de components/ui/Avatar.jsx): iniciales con el color del formulario.
function Avatar({ name = "", color, avatarUrl, size = "md", className, text }) {
  const { accent } = useTheme();
  const { t } = useLanguage();
  const [imageFailed, setImageFailed] = useState(false);
  const sizes = { sm: "h-7 w-7 text-xs", md: "h-9 w-9 text-sm", lg: "h-12 w-12 text-base" };
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold text-white",
        sizes[size],
        className
      )}
      style={{ backgroundColor: color || accent }}
    >
      {avatarUrl && !imageFailed && (
        <img
          src={avatarUrl}
          alt={name ? t("photoOf", { name }) : t("profilePhoto")}
          className="h-full w-full rounded-full object-cover"
          onError={() => setImageFailed(true)}
        />
      )}
      <span className={cn("leading-none", avatarUrl && !imageFailed && "hidden")}>
        {text != null && text !== "" ? text : initials(name) || "?"}
      </span>
    </span>
  );
}

// Feedback (de components/ui/Feedback.jsx): Skeleton y EmptyState del feed.
/* 🆕 Shimmer en vez de pulse: se siente "producto real" en dashboards */
function Skeleton({ className }) {
  return (
    <div className={cn("skeleton-shimmer animate-shimmer rounded-lg", className)} />
  );
}

function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn("ix-empty", className)}>
      {Icon && (
        <div className="ix-orb">
          <Icon className="h-7 w-7" strokeWidth={1.6} />
        </div>
      )}
      <h3 className="font-display text-xl font-medium tracking-tight text-fg">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

// TimeAgo + TimeBadge (de components/ui/TimeAgo.jsx y TimeBadge.jsx):
// la pastilla de la esquina derecha con el tiempo desde la respuesta.
function TimeAgo({ date }) {
  const { t } = useLanguage();

  return useMemo(() => {
    const d = new Date(date);
    const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
    const units = [
      ["year", 31536000, "timeAgoYear"],
      ["month", 2592000, "timeAgoMonth"],
      ["week", 604800, "timeAgoWeek"],
      ["day", 86400, "timeAgoDay"],
      ["hour", 3600, "timeAgoHour"],
      ["minute", 60, "timeAgoMinute"],
    ];

    for (const [, secs, key] of units) {
      const value = Math.floor(seconds / secs);
      if (value >= 1) {
        return `${t("timeAgoAgo")} ${value} ${t(key)}`;
      }
    }
    return t("timeAgoJustNow");
  }, [date, t]);
}

function TimeBadge({ date, className = "" }) {
  return (
    <span className={cn("ix-time", className)}>
      <span className="ix-time-dot" aria-hidden="true" />
      <TimeAgo date={date} />
    </span>
  );
}

// PageHeader: título display grande; `right` recibe el contador.
function PageHeader({ icon: Icon, title, subtitle, right }) {
  return (
    <header className="ix-head">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          {Icon && (
            <span className="grid h-11 w-11 place-items-center rounded-2xl border border-brand-200/60 bg-gradient-to-br from-brand-50 to-brand-100/50 text-brand-700 shadow-sm backdrop-blur-sm dark:border-brand-800/30 dark:from-brand-950/40 dark:to-brand-900/30 dark:text-white">
              <Icon className="h-5 w-5" />
            </span>
          )}
          <h1 className="ix-title">{title}</h1>
        </div>
        {subtitle && <p className="ix-sub">{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}

// Hooks de overlay (de feedback/overlay.ts, vía hooks/useOverlay.ts): el
// Drawer los usa para el focus trap, el bloqueo de scroll y la tecla Escape.
// Misma lógica que el original; en este archivo van sin los tipos de TS.
/* ═══════════════════════════════════════════════════════════════════════
   Primitivas compartidas de overlays (modal, drawer, splash).
   ═══════════════════════════════════════════════════════════════════════ */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const visible = (el) => el.offsetParent !== null || el === document.activeElement;

/**
 * Atrapa el foco dentro del contenedor mientras está activo.
 * Recupera el foco al elemento de origen al cerrar.
 */
function useFocusTrap(containerRef, active, { autoFocus = true } = {}) {
  const restoreRef = useRef(null);

  useEffect(() => {
    if (!active || !containerRef.current) return;
    const root = containerRef.current;
    const list = () => [...root.querySelectorAll(FOCUSABLE)].filter(visible);

    const prev = document.activeElement;
    if (restoreRef.current === null) restoreRef.current = prev;

    // El foco entra al diálogo en el siguiente tick (ya montado y animado).
    const t = window.setTimeout(() => {
      const items = list();
      (items[0] || root).focus?.({ preventScroll: true });
    }, 10);

    const onKey = (e) => {
      if (e.key !== "Tab") return;
      const items = list();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        e.preventDefault();
        return;
      }
      if (e.shiftKey && (document.activeElement === first || document.activeElement === root)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      const restore = restoreRef.current;
      restoreRef.current = null;
      if (autoFocus && restore instanceof HTMLElement && document.contains(restore)) {
        restore.focus?.({ preventScroll: true });
      }
    };
  }, [active, containerRef, autoFocus]);
}

/* Contador compartido: varios overlays a la vez (modal sobre drawer) no
   se pisan al bloquear/restablecer el scroll. */
let locks = 0;
let savedOverflow = "";
let savedPadding = "";

function useBodyScrollLock(active) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    if (locks === 0) {
      savedOverflow = document.body.style.overflow;
      savedPadding = document.body.style.paddingRight;
      // Compensa el scrollbar: abrir un modal no desplaza el contenido.
      const gap = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = "hidden";
      if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    }
    locks += 1;
    return () => {
      locks = Math.max(0, locks - 1);
      if (locks === 0) {
        document.body.style.overflow = savedOverflow;
        document.body.style.paddingRight = savedPadding;
      }
    };
  }, [active]);
}

/** Escape global por capas: solo responde el overlay SUPERIOR.
 *  (p. ej. con la paleta de comandos abierta sobre un modal, Esc cierra la
 *   paleta y deja el modal intacto). */
const escStack = [];

function useEscapeKey(active, onEscape, closeOnEsc = true) {
  useEffect(() => {
    if (!active || !closeOnEsc || typeof document === "undefined") return;
    const entry = {};
    escStack.push(entry);
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (escStack[escStack.length - 1] !== entry) return;
      onEscape?.();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const i = escStack.indexOf(entry);
      if (i >= 0) escStack.splice(i, 1);
    };
  }, [active, onEscape, closeOnEsc]);
}

/* Capas del sistema de overlays (de components/ui/Modal.tsx). */
const MODAL_Z = "var(--z-modal, 60)";
const BACKDROP_Z = "var(--z-modal-backdrop, 50)";

/**
 * Drawer (de components/ui/Drawer.jsx): panel lateral derecho de cristal
 * para el detalle de la respuesta. Accesible: Escape, clic en el fondo y
 * overflow bloqueado. Su fondo (`.drawer-shell`) está en
 * `components/ui/crystal.css`, importado arriba.
 */
function Drawer({ open, onClose, title, subtitle, children, footer, width = "max-w-md" }) {
  const { t } = useLanguage();
  const panelRef = useRef(null);

  useFocusTrap(panelRef, open);
  useBodyScrollLock(open);
  useEscapeKey(open, () => onClose?.());

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0" style={{ zIndex: BACKDROP_Z }}>
      <div
        className="absolute inset-0 animate-fade-in backdrop-blur-sm"
        style={{ background: "var(--overlay-bg)" }}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title || undefined}
        tabIndex={-1}
        className={cn(
          "ix-drawer drawer-shell absolute right-0 top-0 flex h-full w-full flex-col outline-none animate-slide-in-right",
          width
        )}
        style={{ zIndex: MODAL_Z }}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/95 to-transparent dark:via-white/20" />
        <div className="flex items-start justify-between gap-3 border-b border-slate-900/5 bg-[var(--surface)] px-5 py-5 dark:border-white/5">
          <div className="min-w-0">
            {title && <h2 className="truncate font-display text-lg font-medium tracking-tight text-fg">{title}</h2>}
            {subtitle && <p className="mt-0.5 truncate text-xs text-muted">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label={t("close")}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/70 bg-white/70 text-slate-600 shadow-sm transition hover:bg-white hover:text-slate-900 dark:border-white/15 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001eff]/70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 scrollbar-thin">{children}</div>
        {footer && (
          <div className="border-t border-slate-900/5 bg-[var(--surface)] px-5 py-4 dark:border-white/5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

// Button (de components/ui/Button.jsx): botón del pie del drawer («Abrir en
// el formulario»). El aspecto por variante (`btn-*`) sigue viviendo en
// `src/index.css` («SISTEMA DE BOTONES»), como en el original.
const VARIANTS = {
  primary: "btn-primary btn-relief",
  secondary: "btn-secondary btn-relief",
  ghost: "btn-ghost",
  danger: "btn-danger btn-relief",
  outline: "btn-outline btn-relief",
  subtle: "btn-subtle btn-relief",
};

const SIZES = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-[20px]",
  md: "h-10 px-4 text-sm gap-2 rounded-[20px]",
  lg: "h-12 px-6 text-base gap-2.5 rounded-[20px]",
  icon: "h-10 w-10 rounded-[20px]",
  "icon-sm": "h-8 w-8 rounded-[20px]",
};

/* Cuanto más grande el botón, más cuerpo tiene el texto y más estrecho el
   tracking: a 12px un `-0.01em` se nota y afina el conjunto; a 24px estorba.
   El cuerpo sube un grado sobre `font-medium` para que el botón no compita en
   peso con el título que tiene al lado. */
const TYPE = {
  sm: "font-semibold",
  md: "font-semibold tracking-[-0.01em]",
  lg: "font-semibold tracking-[-0.015em]",
  icon: "",
  "icon-sm": "",
};

const Button = forwardRef(function Button(
  { variant = "primary", size = "md", loading = false, className, children, disabled, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "group/btn relative inline-flex select-none items-center justify-center whitespace-nowrap",
        "cursor-pointer border",
        /* Los estados van después del aspecto para que su `box-shadow` gane: los
           dos escriben la misma propiedad y el de hover debe prevalecer. */
        "btn-hi btn-press btn-focus btn-off btn-busy",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        TYPE[size],
        className
      )}
      {...props}
    >
      {/* `data-btn-spinner` no es decorativo: es lo que separa el indicador de
          carga del resto de hijos en `btn-busy` y en la regla que sube el glifo
          al hover. Sin él, el spinner heredaría el `scale` y se detendría. */}
      {loading && (
        <Loader2
          data-btn-spinner
          className="btn-spinner h-4 w-4 shrink-0"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
});

// answerDisplay (de lib/responseDisplay.js): texto visible de una respuesta
// (extracto de la tarjeta y valor en AnswerItem). El texto de «Otros» viaja
// como `otherText` junto a la respuesta o, en `importancia`, anidado en la
// fila de puntuaciones; las etiquetas «Otro/Otra/Other» se sustituyen por él.
const OTHER_LABELS = new Set(["otro", "otra", "otros", "otras", "other", "others"]);

function isOtherLabel(value) {
  return typeof value === "string" && OTHER_LABELS.has(value.trim().toLowerCase());
}

/* Texto localizado de un mapa `{ es, en }`: manda el idioma pedido y solo
   valen textos no vacíos (espejo de lib/responseDisplay.js). */
function i18nText(map, language) {
  if (!map || typeof map !== "object") return "";
  for (const lang of [language, "es", "en"]) {
    const texto = map[lang];
    if (typeof texto === "string" && texto.trim()) return texto;
  }
  return "";
}

function plainText(value) {
  return typeof value === "string" && value.trim() ? value : "";
}

/* Nombre visible de una fila: su texto en el idioma activo. La clave guardada
   es el id (`opt_…`): con la pregunta a mano jamás debe verse el id. */
function rowText(question, id, language) {
  const option =
    (question?.options || []).find((o) => o?.id === id) ||
    (question?.conditionalOption?.id === id ? question.conditionalOption : null);
  if (!option) return id;
  return (
    i18nText(option.label_i18n, language) ||
    plainText(option.label) ||
    i18nText(option.label, language) ||
    plainText(option.value) ||
    id
  );
}

/* Texto de la columna Likert para un valor, en el idioma activo. */
function columnText(question, value, language) {
  const column = (question?.likertColumns || []).find(
    (c) => Number(c?.value) === Number(value),
  );
  if (!column) return String(value);
  return (
    i18nText(column.label_i18n, language) ||
    plainText(column.label) ||
    i18nText(column.label, language) ||
    String(value)
  );
}

/* Claves en el orden del formulario; el mapa llega en el orden del clic. */
function orderedKeys(question, value) {
  const present = Object.keys(value).filter(
    (id) => value[id] !== undefined && value[id] !== null && value[id] !== "",
  );
  const ordered = (question?.options || [])
    .map((o) => o?.id)
    .filter((id) => id && present.includes(id));
  if (question?.conditionalOption?.id && present.includes(question.conditionalOption.id)) {
    ordered.push(question.conditionalOption.id);
  }
  return [...ordered, ...present.filter((id) => !ordered.includes(id))];
}

function answerDisplay(answer, t, question = null, language = null) {
  if (!answer) return "";
  const value = answer.value;
  const otherText =
    typeof answer.otherText === "string" && answer.otherText.trim() !== ""
      ? answer.otherText.trim()
      : "";

  // Clasificación por escala: el text de «Otros» va anidado en una fila.
  if (answer.type === "importancia" && value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const key of Object.keys(value)) {
      const row = value[key];
      if (row !== null && typeof row === "object" && typeof row.otherText === "string" && row.otherText.trim()) {
        return row.otherText.trim();
      }
    }
    const parts = [];
    for (const key of orderedKeys(question, value)) {
      const row = value[key];
      const score = row !== null && typeof row === "object" ? row.value ?? row.priority : row;
      if (Number.isInteger(score)) parts.push(`${rowText(question, key, language)}: ${score}`);
    }
    return parts.join(", ");
  }

  /* Matriz Likert: un valor por fila. Con la pregunta a mano se lee
     «afirmación: texto de la columna» en el orden del formulario; sin ella
     (extractos sin definición), id y valor como único recurso posible. */
  if (answer.type === "likert_matrix" && value !== null && typeof value === "object" && !Array.isArray(value)) {
    const parts = orderedKeys(question, value).map(
      (id) => `${rowText(question, id, language)}: ${columnText(question, value[id], language)}`,
    );
    return parts.join(question ? "\n" : ", ");
  }

  if (otherText) {
    if (Array.isArray(value)) {
      let replaced = false;
      const parts = value.map((v) => {
        if (isOtherLabel(v)) {
          replaced = true;
          return otherText;
        }
        return String(v);
      });
      // Si la etiqueta guardada no era ninguna de las variantes conocidas de
      // «Otros», se añade el texto al final para no ocultar la respuesta real.
      if (!replaced) parts.push(otherText);
      return parts.join(", ");
    }
    return otherText;
  }

  if (value === undefined || value === null || value === "") return "";
  if (Array.isArray(value)) return value.join(", ");
  /* Sí/No localizado (claves `yes`/`no` de LanguageContext vía el helper
     compartido): en `yes_no` se traducen `yes`/`no`, `Yes`/`No` y `Sí`/`No`;
     en el resto de tipos solo el booleano. */
  if (answer.type === "yes_no" || question?.type === "yes_no" || typeof value === "boolean") {
    return yesNoDisplay(value, t);
  }
  return String(value);
}

// copyText (de lib/clipboard.js): copia al portapapeles con respaldo para
// contextos sin `navigator.clipboard`; devuelve si lo consiguió.
async function copyText(text) {
  const value = String(text ?? "");

  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    // Campo oculto fuera de pantalla: seleccionar en un input visible
    // movería el foco y en iOS no copiaría sin selección explícita.
    const tmp = document.createElement("textarea");
    tmp.value = value;
    tmp.setAttribute("readonly", "");
    tmp.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0";
    document.body.appendChild(tmp);
    tmp.select();
    tmp.setSelectionRange(0, value.length);
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      tmp.remove();
    }
  }
}

// AnswerItem (de components/responses/AnswerItem.jsx): una respuesta por
// pregunta en el detalle — número destacado, etiqueta, chip de tipo y valor.
const TYPE_ICONS = {
  short_text: SlidersHorizontal,
  email: Mail,
  phone: Phone,
  date: Calendar,
  time: Clock,
  multiple: Hash,
  single: Hash,
  dropdown: Hash,
  yes_no: SlidersHorizontal,
  importancia: SlidersHorizontal,
  scale: SlidersHorizontal,
  number: SlidersHorizontal,
};

const FIELD_TYPE_LABELS = {
  short_text: "fieldTypeText",
  email: "fieldTypeEmail",
  multiple: "fieldTypeMultiple",
  single: "fieldTypeSingle",
  dropdown: "fieldTypeDropdown",
  date: "fieldTypeDate",
  time: "fieldTypeTime",
  phone: "fieldTypePhone",
  importancia: "fieldTypeScale",
  likert_matrix: "field_likert_matrix",
  scale: "fieldTypeScale",
  yes_no: "fieldTypeYesNo",
  number: "fieldTypeNumber",
};

/**
 * Una respuesta por pregunta, dispuesta como línea de tiempo editorial: el
 * número es real (las preguntas son una secuencia) y va en un nodo con
 * medallón de cristal con anillo y la insignia de su tipo; entre nodo y nodo
 * el riel es un haz de luz que se dibuja al entrar. Las selecciones múltiples son
 * una lista de viñetas y el botón de copiar aparece al pasar el cursor.
 */
function AnswerItem({ index, total = 0, style, question, answer, copyHandler }) {
  const { t, language } = useLanguage();
  const [copied, setCopied] = useState(false);

  /* Etiqueta guardada localizada (ver detalle en lib/i18n.js): las
     conocidas de plantilla («Edad», «Provincia», «¿Cuál es su género?»…)
     y las de por defecto de su tipo se muestran con LanguageContext. */
  const label = localizedStoredLabel(question.label, question.type, t);
  const typeLabel = t(FIELD_TYPE_LABELS[question.type] || "fieldQuestion");
  const Icon = TYPE_ICONS[question.type] || SlidersHorizontal;

  const rawValue = answer ? answer.value : null;
  const otherText =
    typeof answer?.otherText === "string" && answer.otherText.trim() !== ""
      ? answer.otherText.trim()
      : "";

  const isArray = Array.isArray(rawValue);
  const items = isArray
    ? rawValue.map((v, i) => {
        const text = String(v ?? "");
        const isOther = /^(otro|otra|otros|otras|other|others)$/i.test(text.trim());
        return { key: `${question.id ?? index}-${i}`, label: isOther && otherText ? otherText : text };
      })
    : [];

  const valueText = answer ? answerDisplay(answer, t, question, language) : "";

  const handleCopy = async () => {
    if (!valueText) return;
    const ok = await copyText(valueText);
    setCopied(!!ok);
    if (ok) window.setTimeout(() => setCopied(false), 1600);
    toast[ok ? "success" : "error"](ok ? t("copied") : t("copyFailed"));
    copyHandler?.(valueText);
  };

  return (
    <li className="ix-ans" style={style}>
      {/* Riel izquierdo: nodo-medallón (halo, anillo, número, insignia del tipo)
          y haz de luz hasta la siguiente respuesta. Decorativo: la <ol> ya
          numera para los lectores de pantalla. */}
      <div className="ix-ans-rail" aria-hidden="true">
        <span className="ix-ans-n" data-len={String(index + 1).length >= 3 ? "3" : undefined}>
          <span className="ix-ans-halo" />
          <span className="ix-ans-ring" />
          <span className="ix-ans-num">{total >= 10 ? String(index + 1).padStart(2, "0") : index + 1}</span>
          <span className="ix-ans-badge"><Icon /></span>
        </span>
        <span className="ix-ans-beam" />
      </div>
      <div className="ix-ans-card min-w-0 flex-1">
        <div className="ix-ans-head">
          <p className="ix-ans-q">{label}</p>
          <span className="ix-ans-type"><Icon className="h-3 w-3" aria-hidden="true" />{typeLabel}</span>
        </div>
        {isArray && items.length > 0 ? (
          <ul className="ix-bullets">
            {items.map((item) => (
              <li key={item.key} className="ix-bullet">
                <span className="ix-bullet-dot" aria-hidden="true" />
                <span className="ix-bullet-text">{item.label}</span>
              </li>
            ))}
          </ul>
        ) : valueText ? (
          <div className="ix-ans-v">
            <p className="whitespace-pre-wrap break-words">{valueText}</p>
            <button
              onClick={handleCopy}
              disabled={copied}
              data-done={copied || undefined}
              aria-label={t("copyAnswer")}
              title={t("copyAnswer")}
              className="ix-copy"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        ) : (
          <p className="ix-ans-empty">{t("noAnswer")}</p>
        )}
      </div>
    </li>
  );
}

function FilterChip({ active, onClick, color, children }) {
  return (
    <button onClick={onClick} aria-pressed={!!active} data-active={active || undefined} className="ix-chip">
      {color && <span className="ix-chip-dot" style={{ background: color }} />}
      <span className="max-w-[10rem] truncate">{children}</span>
    </button>
  );
}

function Meta({ icon: Icon, label, value, wide }) {
  return (
    <div className={cn("ix-meta", wide && "col-span-2")}>
      <Icon aria-hidden="true" />
      <div className="min-w-0">
        <p className="ix-meta-l">{label}</p>
        <p className="ix-meta-v">{value}</p>
      </div>
    </div>
  );
}

function device(ua, t) {
  const b = /Edg/.test(ua) ? "Edge" : /Chrome/.test(ua) ? "Chrome" : /Firefox/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : t("unknownBrowser");
  const os = /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "";
  return [b, os].filter(Boolean).join(" · ");
}
