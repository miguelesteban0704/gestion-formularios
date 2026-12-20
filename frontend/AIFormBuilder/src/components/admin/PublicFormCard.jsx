import { useNavigate } from "react-router-dom";
import { BarChart3, Building2, ClipboardCheck, Eye, UserRound } from "lucide-react";
import { Card } from "../ui/Card.jsx";
import { Button } from "../ui/Button.jsx";
import { CategoryBadge } from "../ui/CategoryBadge.jsx";
import { BlackTip } from "../ui/BlackTip.jsx";
import { cn } from "@/shared/skills";
import { TimeAgo } from "../ui/TimeAgo.jsx";
import { accents } from "@/shared/styles/tokens";
import { formCardAccent } from "../../lib/formCardAccent.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useRoleT } from "../../lib/roleI18n.js";
import { analyticsPath } from "../../lib/routes.js";
import "./admin.css";

// Rejilla de las 6 columnas (Título | Usuario | Entidad | Visibilidad |
// Rendimiento | Estadísticas). Es una sola constante porque la comparten la
// cabecera de PublicStats y cada fila: si cambia un lado, cambian los dos y
// la alineación no se rompe.
// Reparto a propósito: Usuario va acortada (0.72fr, era 0.90fr) para que la
// pastilla del usuario quede pegada a la de Entidad, y Visibilidad ensanchada
// (0.78fr, era 0.60fr) para dar aire entre su badge y Rendimiento. El total
// sigue siendo 5.25fr, así que el resto de columnas no cambia de ancho.
export const PUBLISHED_COLS =
  "lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.72fr)_minmax(0,0.90fr)_minmax(0,0.78fr)_minmax(0,0.95fr)_minmax(0,0.65fr)]";

// Paleta de acentos alternada por posición, la misma del FormCard. El color
// de la tarjeta lo decide `formCardAccent` por estado y origen; esta paleta
// queda como reserva ante un estado desconocido.
// Los colores que coinciden con la paleta de tarjeta del bento vienen de
// `@/shared/styles/tokens` (var(--accent-*)); el resto son tonos propios de
// la rejilla de formularios (no del sitio) y se dejan como están.
const STRIP = [
  { color: "var(--color-brand-600)" },
  { color: "#4f7cc0" },
  { color: accents.purple },
  { color: "#c79235" },
  { color: accents.coral },
  { color: accents.teal },
  { color: "#5e7fb8" },
  { color: "#b06ca0" },
];

export function MetricTile({ icon: Icon, label, value, tint }) {
  return (
    <BlackTip label={label}>
    <span
      className="inline-flex shrink-0 items-center gap-2.5 rounded-xl border border-[var(--border)] bg-surface-2/70 px-2.5 py-1.5 transition-colors duration-200 group-hover/card:bg-surface"
    >
      <span
        aria-hidden="true"
        className="grid h-6 w-6 place-items-center rounded-lg"
        style={{
          background: `color-mix(in srgb, ${tint} 14%, transparent)`,
          color: `color-mix(in srgb, ${tint} 80%, var(--fg))`,
        }}
      >
        <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-bold leading-none text-ink tabular-nums">{value}</span>
        <span className="mt-1 text-[9px] font-extrabold uppercase leading-none tracking-[0.09em] text-ink-muted">
          {label}
        </span>
      </span>
    </span>
    </BlackTip>
  );
}

const DOT = <span aria-hidden="true" className="h-1 w-1 shrink-0 rounded-full bg-[var(--border)]" />;

function OwnerPill({ name, label }) {
  return (
    <BlackTip label={label} className="max-w-full min-w-0">
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--border)] bg-surface-2 px-2 py-[3px] text-xs font-semibold text-ink-muted">
        <UserRound aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-300" />
        <span className="truncate">{name}</span>
      </span>
    </BlackTip>
  );
}

function initialsOf(name) {
  return (
    String(name || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "–"
  );
}

/* Autor de un evento (creado/modificado): solo el badge de iniciales, con
   el nombre completo en el tooltip negro premium al pasar el mouse. La
   columna estrecha no alcanza para el nombre de texto. */
function AuthorCredit({ name }) {
  return (
    <BlackTip label={name} className="max-w-full min-w-0">
      <span aria-hidden="true" className="adm-avatar">
        {initialsOf(name)}
      </span>
    </BlackTip>
  );
}

/**
 * Columna Título compartida por las dos tablas de formularios del panel de
 * gestión: la de «Formularios publicados» del super_admin (aquí mismo) y la
 * de formularios de la entidad del gestor de entidad (`EntityForms`), que la
 * importa igual que ya importa `MetricTile`. Vive una sola vez para que el
 * diseño no se copie ni se desincronice entre ambas.
 *
 * Muestra el título, el ID corto en una píldora del acento de la tarjeta
 * (`card-pill`) y las fechas como una línea de tiempo creado→modificado:
 * hilo vertical del acento, punto sólido en el origen y hueco en la última
 * edición, etiqueta alineada, fecha en fuerte y autor con avatar de
 * iniciales. `slug` es opcional: solo lo pasa la tabla de la entidad, que
 * enseñaba el slug junto al ID; sin él la celda es exactamente la de
 * publicados.
 */
export function FormTitleCell({ form, slug }) {
  const { language } = useLanguage();
  const rt = useRoleT();
  const isSpanish = language === "es";

  const shortId = `#${String(form._id || "").slice(0, 6).toUpperCase()}`;
  const createdDate = (() => {
    const raw = form.createdAt;
    if (!raw) return "—";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return "—";
    return new Intl.DateTimeFormat(isSpanish ? "es" : "en", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
      .format(d)
      .replace(/\./g, "");
  })();

  return (
    <div className="min-w-0 basis-full lg:basis-auto">
      <h3 className="truncate text-[16px] font-semibold tracking-[-0.012em] text-ink" title={form.title}>
        {form.title}
      </h3>
      <div className="mt-2 flex min-w-0 items-center gap-2">
        <span className="card-pill adm-mono tracking-[0.06em]" aria-hidden="true">
          {shortId}
        </span>
        {slug && (
          <span className="adm-mono min-w-0 truncate text-ink-muted" title={slug}>
            {slug}
          </span>
        )}
      </div>
      <div className="relative mt-2.5 space-y-1.5">
        <span
          aria-hidden="true"
          className="absolute bottom-[7px] left-[3px] top-[7px] w-px"
          style={{
            backgroundImage:
              "linear-gradient(180deg, color-mix(in srgb, var(--card-accent) 65%, transparent), color-mix(in srgb, var(--card-accent) 22%, transparent))",
          }}
        />
        <div className="relative flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="card-accent-fill mt-[5px] h-[7px] w-[7px] shrink-0 rounded-full"
            style={{
              boxShadow: "0 0 0 3px color-mix(in srgb, var(--card-accent) 16%, transparent)",
            }}
          />
          <p className="flex min-w-0 items-center gap-x-2 text-xs leading-tight">
            <span className="w-[4.75rem] shrink-0 text-[10px] font-bold uppercase tracking-[0.09em] text-ink-muted">
              {rt("created")}
            </span>
            <span className="whitespace-nowrap font-semibold tabular-nums text-ink">{createdDate}</span>
            {form.ownerName && (
              <>
                {DOT}
                <AuthorCredit name={form.ownerName} />
              </>
            )}
          </p>
        </div>
        <div className="relative flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-[5px] h-[7px] w-[7px] shrink-0 rounded-full bg-surface"
            style={{
              border: "1.5px solid var(--card-accent)",
              boxShadow: "0 0 0 3px color-mix(in srgb, var(--card-accent) 16%, transparent)",
            }}
          />
          <p className="flex min-w-0 items-center gap-x-2 text-xs leading-tight">
            <span className="w-[4.75rem] shrink-0 text-[10px] font-bold uppercase tracking-[0.09em] text-ink-muted">
              {rt("updated")}
            </span>
            <span className="whitespace-nowrap font-semibold text-ink">
              <TimeAgo date={form.updatedAt} />
            </span>
            {form.updatedByName && (
              <>
                {DOT}
                <AuthorCredit name={form.updatedByName} />
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Tarjeta de estadística de un formulario público del panel del super_admin
 * (solo lectura y solo datos): no hay descargar, copiar enlace, responder,
 * editar ni abrir el formulario. Solo las cifras, quién lo publicó y —en lo
 * público— el acceso a su página de estadísticas (esa es la única acción, y
 * también de solo lectura).
 *
 * La superficie la decide `density`, igual que el design sheet del rediseño:
 *  - "a" (Espaciado): cada tarjeta es una `Card` independiente con su acento.
 *  - "b" (Denso): una fila sin marco, pensada para montarse dentro de un único
 *    panel conectado con `divide-y` (lo hace `PublicStats`).
 *
 * La entidad y el usuario publicador se muestran con "-" cuando no están
 * relacionados (el owner siempre existe; el nombre cae a "-" sin username).
 */
export function PublicFormCard({
  form,
  responses = "—",
  views = "—",
  density = "a",
  index = 0,
}) {
  const { t, language } = useLanguage();
  const rt = useRoleT();
  const navigate = useNavigate();
  /* Misma regla que en `FormCard` (`formCardAccent`): borrador → teal del
     `NavCard` «Borradores»; publicado desde plantilla → dorado del `NavCard`
     «Plantillas»; publicado desde cero → azul del `NavCard` «Publicados». Hoy
     el listado de estadísticas solo recibe publicados, pero la regla queda en
     el componente por si la lista cambia algún día. */
  const accent = formCardAccent(form, STRIP[index % STRIP.length].color);

  const ownerName = form.ownerName || "-";
  const entityName = form.entityName || "-";
  // Ancla para el scroll del panel de resultados de PremiumSearchBar.
  const anchorId = `pub-form-${form._id || ""}`;

  const inner = (
    <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-3", PUBLISHED_COLS)}>
      {/* Columna 1: título y su ficha de identidad (celda compartida con la tabla de la entidad). */}
      <FormTitleCell form={form} />

      {/* Columna 2: usuario que publicó */}
      <div className="min-w-0">
        <OwnerPill name={ownerName} label={rt("publishedBy")} />
      </div>

      {/* Columna 3: entidad relacionada */}
      <div className="min-w-0">
        <BlackTip label={rt("entity")} className="max-w-full min-w-0">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--border)] bg-surface-2 px-2 py-[3px] text-xs font-semibold text-ink-muted">
            <Building2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-300" />
            <span className="truncate">{entityName}</span>
          </span>
        </BlackTip>
      </div>

      {/* Columna 4: visibilidad (público / enlace / requiere autenticación) */}
      <div className="self-center">
        <CategoryBadge type={form.visibility} className="shrink-0" />
      </div>

      {/* Columna 5: rendimiento (respuestas y vistas) */}
      <div className="flex flex-wrap items-center gap-2.5">
        <MetricTile icon={ClipboardCheck} label={t("responses")} value={responses} tint="var(--color-brand-600)" />
        <MetricTile icon={Eye} label={t("views")} value={views} tint="var(--color-warning)" />
      </div>

      {/* Columna 6: acceso a las estadísticas del formulario. Solo lo público:
          el backend le veta las de un privado al super_admin (`canSeeStats`),
          así que la celda de un privado se queda vacía en vez de prometer un
          rebote. También se oculta para "Privado" (unlisted) porque no tiene
          página de estadísticas pública. */}
      <div className="flex items-center">
        {form.visibility === "public" && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(analyticsPath(language, String(form._id)))}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            {t("insights")}
          </Button>
        )}
      </div>
    </div>
  );

  // Densidad "b": fila conectada dentro del panel único que monta PublicStats
  // (separadores `divide-y`, hover de fila y esquinas redondeadas en los extremos).
  // Recibe `--card-accent` igual que la espaciada para que `FormTitleCell`
  // pinte el hilo, el punto y el borde del acento del formulario (teal =
  // borrador, dorado = plantilla, azul = desde cero) en vez de caer en azul
  // por defecto en todas las filas.
  if (density === "b") {
    return (
      <li
        id={anchorId}
        className="group/card relative scroll-mt-24 px-4 py-3.5 transition-colors duration-200 hover:bg-surface-2 sm:px-5 first:rounded-t-[var(--card-radius)] last:rounded-b-[var(--card-radius)]"
        style={{ "--card-accent": accent }}
      >
        {inner}
      </li>
    );
  }

  return (
    <Card
      hover
      id={anchorId}
      className="group/card relative scroll-mt-24 overflow-visible"
      style={{ "--card-accent": accent }}
    >
      <div className="p-4 sm:p-5">{inner}</div>
    </Card>
  );
}