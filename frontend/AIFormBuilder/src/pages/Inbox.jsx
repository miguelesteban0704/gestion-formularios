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
} from "lucide-react";
import { insightsApi } from "../services/index.js";
import { useDebounce } from "../hooks/useDebounce.js";
import { RespondentCard } from "../components/responses/RespondentCard.jsx";
import { cn, formatDate, formatDuration, initials } from "../lib/utils.js";
import { useTheme } from "../hooks/useTheme.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { responsesPath } from "../lib/routes.js";
// El cristal del drawer (`.drawer-shell`) vivía en crystal.css, importado por
// Drawer.jsx; al integrarlo aquí, la página lo importa directamente.
import "../components/ui/crystal.css";

export default function Inbox() {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounce(searchInput, 300);
  const [formFilter, setFormFilter] = useState("all");
  const [active, setActive] = useState(null);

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
      .inbox({ search })
      .then((d) => setResponses(d.responses))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [search, isAuthenticated, authLoading]);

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

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = formFilter === "all" ? responses : responses.filter((r) => r.formId === formFilter);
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
        const val = Array.isArray(a.value)
          ? a.value.join(" ")
          : String(a.value ?? "");
        if (val.toLowerCase().includes(needle)) return true;
        if (a.otherText && a.otherText.toLowerCase().includes(needle)) return true;
        return false;
      });
    });
  }, [responses, formFilter, search]);

  const primaryAnswer = (r) => {
    const named = r.answers.find((a) => a.type === "short_text" && a.value);
    const emailed = r.answers.find((a) => a.type === "email" && a.value);
    // Si la respuesta pasó por el IDP (formulario privado), la identidad
    // verificada manda sobre lo que el encuestado escribiera en los campos.
    const idp = !r.isAnonymous && r.respondentSub;
    const name = (idp && r.respondentName) || named?.value || t("anonymous");
    const email = (idp && r.respondentEmail) || emailed?.value || "";
    const snippet = r.answers
      .filter((a) => !["short_text", "email"].includes(a.type))
      .map((a) => answerDisplay(a))
      .filter(Boolean)
      .join(" · ");
    return { name: String(name), email: String(email), snippet: String(snippet).slice(0, 90) };
  };

  return (
    <div className="animate-page-enter mx-auto max-w-5xl px-4 py-8 lg:px-8">
      <PageHeader icon={InboxIcon} title={t("inbox")} subtitle={t("recentResponses")} />

      {/* Toolbar */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterChip active={formFilter === "all"} onClick={() => setFormFilter("all")}>
            {t("allFormsFilter")}
          </FilterChip>
          {forms.slice(0, 6).map((f) => (
            <FilterChip key={f.id} active={formFilter === f.id} onClick={() => setFormFilter(f.id)} color={f.color}>
              {f.title}
            </FilterChip>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder={t("searchResponses")} className="h-9 pl-9" />
        </div>
      </div>

      {/* Feed */}
      <div className="mt-4 space-y-2.5">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)
        ) : shown.length === 0 ? (
          <EmptyState
            icon={InboxIcon}
            title={searchInput ? t("noMatchingResponses") : t("inboxEmpty")}
            description={searchInput ? t("searchFormsHint") : t("responsesWillAppear")}
          />
        ) : (
          shown.map((r) => {
            const { name, email, snippet } = primaryAnswer(r);
            return (
              <button
                key={r._id}
                onClick={() => setActive(r)}
                className="group flex w-full items-center gap-4 rounded-lg border border-default bg-surface p-4 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-card"
              >
                <Avatar name={name} color={r.formColor} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-medium text-fg">{name}</p>
                    {!r.isAnonymous && r.respondentSub && (
                      <span
                        role="img"
                        aria-label={t("idpVerified")}
                        title={t("idpVerified")}
                        className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300"
                      >
                        <ShieldCheck className="h-3 w-3" strokeWidth={2.2} />
                      </span>
                    )}
                    <Badge variant="brand">{r.formTitle}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-muted">{email || snippet || t("noAnswers")}</p>
                </div>
                <span className="hidden whitespace-nowrap text-xs text-muted sm:block"><TimeBadge date={r.submittedAt} /></span>
              </button>
            );
          })
        )}
      </div>

      {/* Detail drawer */}
      <Drawer
        open={!!active}
        onClose={() => setActive(null)}
        title={active ? primaryAnswer(active).name : t("response")}
        subtitle={active?.formTitle}
        footer={
          active && (
            <Button variant="secondary" size="sm" className="w-full" onClick={() => navigate(responsesPath(language, active.formId))}>
              <ExternalLink className="h-4 w-4" /> {t("openInForm")}
            </Button>
          )
        }
      >
        {active && (
          <div className="space-y-5">
            {!active.isAnonymous && active.respondentSub && <RespondentCard response={active} />}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Meta icon={Calendar} label={t("submitted")} value={formatDate(active.submittedAt)} />
              <Meta icon={Clock} label={t("completion")} value={formatDuration(active.completionTime)} />
            </div>
            {active.meta?.userAgent && <Meta icon={Monitor} label={t("device")} value={device(active.meta.userAgent, t)} wide />}
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("answers")}</p>
              {active.answers.map((a) => (
                <div key={a.questionId}>
                  <AnswerItem index={active.answers.indexOf(a)} question={{ id: a.questionId, label: a.label, type: a.type }} answer={a} />
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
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
          alt={name ? `Foto de ${name}` : "Foto de perfil"}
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

// Feedback (de components/ui/Feedback.jsx): Skeleton, Badge y EmptyState del feed.
/* 🆕 Shimmer en vez de pulse: se siente "producto real" en dashboards */
function Skeleton({ className }) {
  return (
    <div className={cn("skeleton-shimmer animate-shimmer rounded-lg", className)} />
  );
}

const BADGE_VARIANTS = {
  default:
    "border border-line bg-surface-2 text-ink-muted",
  brand:
    "bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200",
  green:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  amber:
    "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  gray:
    "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

function Badge({ variant = "default", className, children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        BADGE_VARIANTS[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-16 text-center",
        className
      )}
    >
      {Icon && (
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-900/30">
          <Icon className="h-7 w-7" />
        </div>
      )}
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm text-ink-muted">{description}</p>
      )}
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
    <span className={className}>
      <span
        className="inline-flex items-center gap-1 rounded-full border border-brand-500/30 bg-brand-500 text-white px-2 py-0.5 text-[10px] font-semibold tracking-tight transition-all duration-200 shadow-lg shadow-brand-500/25 dark:shadow-brand-900/20 hover:bg-brand-600 hover:border-brand-400 hover:shadow-brand-500/40 dark:hover:bg-brand-400"
      >
        <TimeAgo date={date} />
      </span>
    </span>
  );
}

// PageHeader (de pages/Insights.jsx): cabecera de la página (icono + título).
function PageHeader({ icon: Icon, title, subtitle, right }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-brand-200/60 bg-gradient-to-br from-brand-50 to-brand-100/50 text-brand-700 shadow-sm backdrop-blur-sm dark:border-brand-800/30 dark:from-brand-950/40 dark:to-brand-900/30 dark:text-brand-300">
            <Icon className="h-5 w-5" />
          </span>
        )}
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-white">{title}</h1>
          {subtitle && <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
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
          "drawer-shell absolute right-0 top-0 flex h-full w-full flex-col outline-none animate-slide-in-right",
          width
        )}
        style={{ zIndex: MODAL_Z }}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/95 to-transparent dark:via-white/20" />
        <div className="flex items-start justify-between gap-3 border-b border-slate-900/5 px-5 py-5 dark:border-white/5">
          <div className="min-w-0">
            {title && <h2 className="truncate text-base font-semibold tracking-tight text-fg">{title}</h2>}
            {subtitle && <p className="mt-0.5 truncate text-xs text-muted">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label={t("close")}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/70 bg-white/70 text-slate-600 shadow-sm backdrop-blur-md transition hover:bg-white hover:text-slate-900 dark:border-white/15 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scrollbar-thin">{children}</div>
        {footer && (
          <div className="border-t border-slate-900/5 bg-white/45 px-5 py-4 backdrop-blur-md dark:border-white/5 dark:bg-slate-900/30">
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

function answerDisplay(answer) {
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
    for (const key of Object.keys(value)) {
      const row = value[key];
      const score = row !== null && typeof row === "object" ? row.value ?? row.priority : row;
      if (Number.isInteger(score)) parts.push(`${key}: ${score}`);
    }
    return parts.join(", ");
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
  if (typeof value === "boolean") return value ? "Yes" : "No";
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
  scale: "fieldTypeScale",
  yes_no: "fieldTypeYesNo",
  number: "fieldTypeNumber",
};

/**
 * Una respuesta por pregunta: tarjeta premium de cristal con número de
 * pregunta destacado, etiqueta, chip de tipo y el valor.
 *
 * Si la respuesta es un array (selección múltiple, casillas), cada opción se
 * renderiza como una fila con viñeta premium alineada verticalmente con el
 * texto, en lugar de un texto pegado por comas ("punto y seguido").
 */
function AnswerItem({ index, question, answer, copyHandler }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const label = question.label || t("fieldQuestion");
  const typeKey = FIELD_TYPE_LABELS[question.type] || "fieldQuestion";
  const typeLabel = t(typeKey);
  const Icon = TYPE_ICONS[question.type] || SlidersHorizontal;

  const rawValue = answer ? answer.value : null;
  const otherText =
    typeof answer?.otherText === "string" && answer.otherText.trim() !== ""
      ? answer.otherText.trim()
      : "";

  const isArray = Array.isArray(rawValue);
  const isAnswered =
    answer &&
    (isArray ? rawValue.length > 0 : rawValue !== undefined && rawValue !== null && rawValue !== "");

  const items = isArray
    ? rawValue.map((v, i) => {
        const label = String(v ?? "");
        const isOther = /^(otro|otra|otros|otras|other|others)$/i.test(label.trim());
        const display = isOther && otherText ? otherText : label;
        return { key: `${question.id ?? index}-${i}`, label: display, isOther };
      })
    : [];

  const valueText = answer ? answerDisplay(answer) : "";

  const handleCopy = async () => {
    if (!valueText) return;
    const ok = await copyText(valueText);
    setCopied(!!ok);
    toast[ok ? "success" : "error"](ok ? t("copied") : t("copyFailed"));
    copyHandler?.(valueText);
  };

  return (
    <div
      className={cn(
        "relative rounded-2xl border border-default bg-surface-2/40 p-4 overflow-hidden group",
        "hover:border-brand-500/30 hover:bg-brand-50/10 dark:hover:border-brand-500/10 dark:hover:bg-brand-50/5",
        "transition-[border-color,background-color] duration-200"
      )}
    >
      {/* Número de pregunta destacado: círculo de marca con el número centrado */}
      <div className="absolute top-4 left-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-500 text-white shadow-lg shadow-brand-500/25 dark:shadow-brand-900/20">
        <span className="text-[13px] font-bold leading-none">{index + 1}</span>
      </div>

      <div className="relative pl-14 pr-10 pt-3 pb-2">
        {/* Etiqueta de la pregunta */}
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted mb-0.5">
          {t("fieldQuestion")}
        </p>
        <p className="text-sm font-semibold text-fg leading-snug break-words">{label}</p>

        {/* Chip de tipo + estado de respuesta */}
        <div className="mt-3 flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-default/50 bg-surface-2/70 dark:bg-slate-900/60 px-2 py-0.5 text-[10px] font-medium text-muted">
            <Icon className="h-3 w-3 text-brand-500 dark:text-brand-400" />
            <span>{typeLabel}</span>
          </div>
          <span className={cn(
            "inline-flex h-5 items-center rounded-full px-1.5 text-[10px] font-semibold leading-none",
            isAnswered
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/50"
              : "bg-surface-2/50 text-muted border border-default/50"
          )}>
            {isAnswered ? t("answered") : t("noAnswer")}
          </span>
        </div>

        {/* Valor de la respuesta */}
        <div className="mt-3">
          {isArray && items.length > 0 ? (
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.key} className="flex items-center gap-3">
                  {/* Viñeta premium: anillo de marca con punto central */}
                  <div className="relative shrink-0">
                    <div className="h-3.5 w-3.5 rounded-full border border-brand-500/40 bg-brand-50/60 dark:bg-brand-950/40 dark:border-brand-500/30" />
                    <div className="absolute -top-0.5 -left-0.5 h-4 w-4 rounded-full border border-brand-500 bg-transparent" />
                    <div className="absolute top-[30%] left-[30%] h-1 w-1 rounded-full bg-brand-600 dark:bg-brand-400" />
                  </div>
                  <span className="text-sm text-fg leading-relaxed break-words min-w-0">{item.label}</span>
                </li>
              ))}
            </ul>
          ) : valueText ? (
            <div className="relative break-words text-base text-fg leading-relaxed">
              <p className="whitespace-pre-wrap">{valueText}</p>
              <button
                onClick={handleCopy}
                disabled={copied}
                aria-label={t("copyAnswer")}
                title={t("copyAnswer")}
                className={cn(
                  "absolute right-0 top-0 -mr-1 -mt-1 flex h-7 w-7 items-center justify-center rounded-full border border-default bg-white/90 text-muted transition-all duration-200",
                  "hover:bg-brand-50 hover:text-brand-600 dark:bg-white/10 dark:border-white/20 dark:text-slate-400 dark:hover:bg-brand-500 dark:hover:text-white",
                  copied ? "bg-brand-500 text-white border-brand-500" : ""
                )}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ) : (
            <p className="text-base text-muted/60 italic">{t("noAnswer")}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, color, children }) {
  return (
    <button
      onClick={onClick}
      className={
        "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors " +
        (active ? "bg-brand-600 text-on-brand-600 shadow-soft" : "border border-default text-muted hover:text-fg")
      }
    >
      {color && <span className="h-2 w-2 rounded-full" style={{ background: active ? "#fff" : color }} />}
      <span className="max-w-[10rem] truncate">{children}</span>
    </button>
  );
}

function Meta({ icon: Icon, label, value, wide }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <div className="flex items-center gap-2.5 rounded-xl border border-default bg-surface-2/50 p-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-muted">{label}</p>
          <p className="truncate text-sm font-medium text-fg">{value}</p>
        </div>
      </div>
    </div>
  );
}

function device(ua, t) {
  const b = /Edg/.test(ua) ? "Edge" : /Chrome/.test(ua) ? "Chrome" : /Firefox/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : t("unknownBrowser");
  const os = /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "";
  return [b, os].filter(Boolean).join(" · ");
}
