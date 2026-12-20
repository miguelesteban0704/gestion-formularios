import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FormsGrid } from "../components/forms/FormsGrid.jsx";
import { toast } from "sonner";
import {
  ArrowRight,
  Sparkles,
  MessageSquareText,
  Users,
  UtensilsCrossed,
  GraduationCap,
  Ticket,
  Briefcase,
  Headphones,
  Rocket,
  FileText,
  ListChecks,
  Search,
  X,
  LayoutGrid,
  Layers,
} from "lucide-react";
import { TEMPLATES, TEMPLATE_CATEGORIES, localizeTemplateForm, normalizeTemplateForm } from "../lib/templates.js";
import { formApi } from "../services/index.js";
import { Button } from "../components/ui/Button.jsx";
import { TemplatePreview } from "../components/forms/TemplatePreview.jsx";
import { isStatic } from "../lib/fieldTypes.js";
import { cn } from "../lib/utils.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { isGuest } from "../lib/roles.js";
import { builderPath, siteBuilderPath } from "../lib/routes.js";

/*
 * Galeria de plantillas · diseño "Escaparate".
 *
 * La logica es la de siempre (construccion de plantillas, filtro por categoria,
 * `applyTemplate` con invitado/IDP y rutas del constructor). Lo nuevo es la
 * presentacion — estilos en index.css, clases `tp-*`:
 *   · Cabecera con estadisticas de la galeria.
 *   · Filtros por categoria con contador + buscador (sin acentos).
 *   · Una plantilla destacada a ancho completo cuando no hay filtro ni busqueda.
 *   · Tarjetas "de escaparate": la vista previa vive en una ventana con acento
 *     propio, hay foco de luz que sigue al cursor y un medidor de preguntas.
 * Cada plantilla lleva un acento (tokens semanticos); ningun hex.
 */

const ICONS = {
  feedback: MessageSquareText,
  employee: Users,
  restaurant: UtensilsCrossed,
  course: GraduationCap,
  conference: Ticket,
  job: Briefcase,
  support: Headphones,
  lead: Rocket,
  premium_survey: ListChecks,
};

// Acento de cada plantilla: la marca (#001adb) predomina en todas.
const BRAND = "var(--color-brand-500)";
const ACCENTS = {
  feedback: BRAND,
  conference: BRAND,
  premium_survey: BRAND,
};

// Plantilla que se destaca arriba; si no existe se usa la primera.
const FEATURED_ID = "premium_survey";

const COPY = {
  es: {
    gallery: "Galería",
    featured: "Destacada",
    statTemplates: "plantillas",
    statCategories: "categorías",
    statQuestions: "preguntas listas",
    search: "Buscar plantillas...",
    clear: "Borrar búsqueda",
    noneTitle: "Ninguna plantilla coincide",
    noneHint: "Prueba con otra palabra o cambia de categoría.",
    noneReset: "Ver todas",
    results: (n) => (n === 1 ? "1 plantilla" : `${n} plantillas`),
  },
  en: {
    gallery: "Gallery",
    featured: "Featured",
    statTemplates: "templates",
    statCategories: "categories",
    statQuestions: "ready questions",
    search: "Search templates...",
    clear: "Clear search",
    noneTitle: "No template matches",
    noneHint: "Try another word or switch category.",
    noneReset: "Show all",
    results: (n) => (n === 1 ? "1 template" : `${n} templates`),
  },
};

// Minusculas y sin acentos, para que "reunion" encuentre "Reunión".
function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// Posicion del cursor dentro de la tarjeta: alimenta el foco de luz (CSS). Se
// escribe directamente en el nodo, sin estado ni renders.
function trackPointer(event) {
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  el.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

export default function Templates({ guestMode = false }) {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { isAuthenticated, user, loginAsGuest } = useAuth();
  const copy = COPY[language === "es" ? "es" : "en"];
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [creatingId, setCreatingId] = useState(null);

  // Build each template's data. Depends on category filter so it updates when
  // the user changes categories or selects a different template.
  const built = useMemo(
    () =>
      TEMPLATES.map((t) => {
        const def = t.build();
        return {
          ...t,
          questions: def.questions,
          questionCount: def.questions.filter((q) => !isStatic(q.type)).length,
        };
      }),
    []
  );

  const needle = normalize(query);
  const searching = needle.length > 0;

  const matchesQuery = (template) =>
    !searching ||
    [
      t(`template_${template.id}_name`),
      t(`template_${template.id}_description`),
      t(`template_${template.id}_category`),
    ].some((text) => normalize(text).includes(needle));

  const filtered = (category === "All" ? built : built.filter((tpl) => tpl.category === category)).filter(
    matchesQuery
  );

  // La destacada solo se muestra sin filtro ni busqueda; entonces no se repite
  // en la cuadricula.
  const featured =
    category === "All" && !searching ? built.find((tpl) => tpl.id === FEATURED_ID) || built[0] : null;
  const gridItems = featured ? filtered.filter((tpl) => tpl.id !== featured.id) : filtered;

  const totalQuestions = built.reduce((sum, tpl) => sum + tpl.questionCount, 0);
  const maxQuestions = Math.max(1, ...built.map((tpl) => tpl.questionCount));
  const categoryCount = (cat) => (cat === "All" ? built.length : built.filter((tpl) => tpl.category === cat).length);

  const applyTemplate = async (template) => {
    /* Se decide ANTES de la sesion anonima: un invitado edita en el sitio
       (`/constructor/...`), no bajo el alias del panel. */
    const enElSitio = !isAuthenticated || isGuest(user);
    setCreatingId(template.id);
    try {
      // Escaparate: el invitado estrena dueño propio sin pasar por el IDP.
      if (guestMode && !isAuthenticated) await loginAsGuest();
      const form = await formApi.create({
        ...normalizeTemplateForm(localizeTemplateForm(template.build(), language)),
        creationSource: "template",
      });
      toast.success(t("formCreatedTemplate"));
      navigate(enElSitio ? siteBuilderPath(form._id) : builderPath(language, form._id, {}, user?.entity?.code));
    } catch (err) {
      toast.error(err.message);
      setCreatingId(null);
    }
  };

  const resetFilters = () => {
    setCategory("All");
    setQuery("");
  };

  return (
    <div className="tp-page animate-page-enter mx-auto max-w-7xl px-4 py-8 lg:px-8">
      {/* Header */}
      <header className="tp-hero">
        <span className="tp-hero-orb" aria-hidden="true" />
        <div className="tp-hero-copy">
          <span className="tp-eyebrow">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            {copy.gallery}
          </span>
          <h1 className="tp-title" style={{ fontFamily: "var(--font-display)" }}>
            {t("templates")}
          </h1>
          <p className="tp-sub">{t("premiumTemplates")}</p>
        </div>

        <dl className="tp-stats">
          <div className="tp-stat">
            <dt>{copy.statTemplates}</dt>
            <dd>{built.length}</dd>
          </div>
          <div className="tp-stat">
            <dt>{copy.statCategories}</dt>
            <dd>{Math.max(0, TEMPLATE_CATEGORIES.length - 1)}</dd>
          </div>
          <div className="tp-stat">
            <dt>{copy.statQuestions}</dt>
            <dd>{totalQuestions}</dd>
          </div>
        </dl>
        {/* AI feature hidden - retained in code: the "Generate with AI" button used
            to live here (Sparkles -> goAi -> builderPath(..., { ai: true })). The
            AIGenerateModal is still mounted in Builder, but nothing in the UI can
            open it anymore. */}
      </header>

      {/* Category filter + search */}
      <div className="tp-toolbar">
        <div className="tp-filters">
          {TEMPLATE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={cn("tp-filter", category === cat && "is-active")}
            >
              {cat === "All" ? (
                <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              ) : null}
              <span>{cat === "All" ? t("all") : t(`category_${cat.toLowerCase()}`)}</span>
              <span className="tp-filter-count" aria-hidden="true">
                {categoryCount(cat)}
              </span>
            </button>
          ))}
        </div>

        <div className="tp-search">
          <Search className="tp-search-icon" aria-hidden="true" />
          <input
            type="text"
            role="searchbox"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) setQuery("");
            }}
            placeholder={copy.search}
            aria-label={copy.search}
            autoComplete="off"
            spellCheck={false}
            className="tp-search-input"
          />
          {query && (
            <button type="button" className="tp-search-clear" aria-label={copy.clear} onClick={() => setQuery("")}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {searching || category !== "All" ? copy.results(filtered.length) : ""}
      </p>

      {/* Destacada: entra y sale con la MISMA coreografía en dos fases del
          filtro de formularios (FormsGrid/filterMotion), no con un fundido
          propio. Al cambiar de categoría o buscar, se funde en su sitio y
          desaparece tras el relevo; al volver a «Todas», entra escalonada. */}
      <FormsGrid
        forms={featured ? [featured] : []}
        getId={(template) => template.id}
        className="tp-feature-slot"
        empty={null}
      >
        {(template) => (
          <FeaturedTemplate
            template={template}
            t={t}
            copy={copy}
            busy={creatingId === template.id}
            onUse={() => applyTemplate(template)}
          />
        )}
      </FormsGrid>

      {/* Grid: la MISMA animación en dos fases que el filtro de formularios
          (FormsGrid/filterMotion) — las que salen o cambian de celda se funden
          en su sitio y, tras el relevo, entran las nuevas sin solaparse. */}
      <FormsGrid
        forms={gridItems}
        getId={(template) => template.id}
        className="tp-grid"
        empty={
          filtered.length === 0 ? (
            <div className="tp-empty">
              <Layers className="h-6 w-6" aria-hidden="true" />
              <p className="tp-empty-title">{copy.noneTitle}</p>
              <p className="tp-empty-hint">{copy.noneHint}</p>
              <button type="button" className="tp-empty-btn" onClick={resetFilters}>
                {copy.noneReset}
              </button>
            </div>
          ) : (
            <div aria-hidden="true" />
          )
        }
      >
        {(template, index) => {
          const Icon = ICONS[template.id] || FileText;
          const busy = creatingId === template.id;
          return (
            <article
              className="tp-card group"
              data-busy={busy ? "true" : undefined}
              style={{
                "--tp-accent": ACCENTS[template.id] || BRAND,
                "--i": index,
              }}
              onPointerMove={trackPointer}
            >
              <span className="tp-card-spot" aria-hidden="true" />

              {/* La vista previa vive en una "ventana" con el acento propio. */}
              <div className="tp-stage" aria-hidden="true">
                <div className="tp-stage-bar">
                  <i />
                  <i />
                  <i />
                </div>
                <div className="tp-stage-body">
                  <TemplatePreview questions={template.questions} />
                </div>
                <span className="tp-stage-fade" />
              </div>

              <div className="tp-body">
                <div className="tp-head">
                  <span className="tp-gem">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="tp-name" title={t(`template_${template.id}_name`)}>
                      {t(`template_${template.id}_name`)}
                    </h3>
                    <p className="tp-cat">{t(`template_${template.id}_category`)}</p>
                  </div>
                </div>

                <p className="tp-desc">{t(`template_${template.id}_description`)}</p>

                <div className="tp-foot">
                  <span className="tp-count">
                    <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {template.questionCount} {t("questions")}
                    </span>
                    <span className="tp-meter" aria-hidden="true">
                      <i style={{ width: `${Math.max(12, (template.questionCount / maxQuestions) * 100)}%` }} />
                    </span>
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="tp-cta group-hover:bg-brand-gradient group-hover:border-transparent"
                    loading={busy}
                    onClick={() => applyTemplate(template)}
                  >
                    {t("useTemplate")} <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </article>
          );
        }}
      </FormsGrid>
    </div>
  );
}

/** Plantilla destacada: ancho completo, con aurora y aro de luz. */
function FeaturedTemplate({ template, t, copy, busy, onUse }) {
  const Icon = ICONS[template.id] || FileText;
  return (
    <article
      className="tp-feature group"
      data-busy={busy ? "true" : undefined}
      style={{ "--tp-accent": ACCENTS[template.id] || BRAND }}
      onPointerMove={trackPointer}
    >
      <span className="tp-card-spot" aria-hidden="true" />
      <div className="tp-feature-copy">
        <span className="tp-badge">
          <Sparkles className="h-3 w-3" strokeWidth={2.25} aria-hidden="true" />
          {copy.featured}
        </span>
        <div className="tp-head">
          <span className="tp-gem tp-gem--lg">
            <Icon className="h-6 w-6" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="tp-feature-name" style={{ fontFamily: "var(--font-display)" }}>
              {t(`template_${template.id}_name`)}
            </h2>
            <p className="tp-cat">{t(`template_${template.id}_category`)}</p>
          </div>
        </div>
        <p className="tp-feature-desc">{t(`template_${template.id}_description`)}</p>
        <div className="tp-feature-foot">
          <span className="tp-count tp-count--pill">
            <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
            {template.questionCount} {t("questions")}
          </span>
          <Button variant="primary" size="md" loading={busy} onClick={onUse}>
            {t("useTemplate")} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="tp-feature-stage" aria-hidden="true">
        <div className="tp-stage tp-stage--lg">
          <div className="tp-stage-bar">
            <i />
            <i />
            <i />
          </div>
          <div className="tp-stage-body">
            <TemplatePreview questions={template.questions} />
          </div>
          <span className="tp-stage-fade" />
        </div>
      </div>
    </article>
  );
}
