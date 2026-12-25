import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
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
  Star,
  X,
  LayoutGrid,
  LayoutTemplate,
  Layers,
  FolderKanban,
} from "lucide-react";
import { TEMPLATES, TEMPLATE_CATEGORIES, localizeTemplateForm, normalizeTemplateForm } from "../lib/templates.js";
import { FormsGrid } from "../components/forms/FormsGrid.jsx";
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
 * Galería de plantillas · diseño «Cobalto» (v2).
 *
 * La lógica es la de siempre (construcción de plantillas, filtro por categoría,
 * `applyTemplate` con invitado/IDP y rutas del constructor). Lo nuevo es la
 * presentación — estilos en index.css, clases `tp-*`:
 *   · Cabecera cobalto con fragmentos de formulario flotantes que reaccionan al
 *     cursor (parallax), buscador con atajo «/» y cifras que cuentan hacia arriba.
 *   · Filtros con un indicador que se desliza hasta la categoría activa.
 *   · Plantilla destacada con escenario cobalto y la vista previa en perspectiva.
 *   · Tarjetas: arriba un escenario cobalto con la vista previa asomando en una
 *     ventana y un número gigante de fondo; abajo, el contenido. Inclinación 3D
 *     leve y foco de luz que siguen al cursor.
 *
 * COLOR: las tarjetas y la cabecera usan #001ADB como color principal, por
 * petición expresa. Vive en UN solo sitio (`--tp-blue`, en `.tp-page` de
 * index.css) y de él salen todos los tonos; cambiarlo allí cambia toda la
 * galería. Es la única excepción a «solo tokens de marca» de esta pantalla.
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
  form_management: FolderKanban,
};

// Plantilla que se destaca arriba; si no existe se usa la primera.
const FEATURED_ID = "premium_survey";

const COPY = {
  es: {
    gallery: "Galería de plantillas",
    featured: "Destacada",
    statTemplates: "plantillas",
    statCategories: "categorías",
    statQuestions: "preguntas listas",
    search: "Busca por nombre, tema o categoría…",
    clear: "Borrar búsqueda",
    noneTitle: "Ninguna plantilla coincide",
    noneHint: "Prueba con otra palabra o cambia de categoría.",
    noneReset: "Ver todas",
    results: (n) => (n === 1 ? "1 plantilla" : `${n} plantillas`),
  },
  en: {
    gallery: "Template gallery",
    featured: "Featured",
    statTemplates: "templates",
    statCategories: "categories",
    statQuestions: "ready questions",
    search: "Search by name, topic or category…",
    clear: "Clear search",
    noneTitle: "No template matches",
    noneHint: "Try another word or switch category.",
    noneReset: "Show all",
    results: (n) => (n === 1 ? "1 template" : `${n} templates`),
  },
};

// Minúsculas y sin acentos, para que «reunion» encuentre «Reunión».
function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

// Cifra que cuenta de 0 al valor (ease-out cúbico). Con movimiento reducido
// muestra el valor final de inmediato.
function useCountUp(target, duration = 1000) {
  const [value, setValue] = useState(() => (typeof window === "undefined" || prefersReducedMotion() ? target : 0));
  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target);
      return undefined;
    }
    let raf = 0;
    let start = 0;
    const step = (now) => {
      if (!start) start = now;
      const progress = Math.min(1, (now - start) / duration);
      setValue(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

// Posición del cursor dentro de la tarjeta (foco de luz) y leve inclinación 3D.
// Se escribe directamente en el nodo, sin estado ni renders; solo con ratón.
function trackCard(event) {
  if (event.pointerType && event.pointerType !== "mouse") return;
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  el.style.setProperty("--mx", `${x}px`);
  el.style.setProperty("--my", `${y}px`);
  el.style.setProperty("--ry", `${((x / rect.width - 0.5) * 6).toFixed(2)}deg`);
  el.style.setProperty("--rx", `${(-(y / rect.height - 0.5) * 6).toFixed(2)}deg`);
}

function resetCard(event) {
  const el = event.currentTarget;
  ["--mx", "--my", "--rx", "--ry"].forEach((name) => el.style.removeProperty(name));
}

// Parallax de los fragmentos de la cabecera: −1…1 desde el centro.
function trackHero(event) {
  if (event.pointerType && event.pointerType !== "mouse") return;
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--hx", ((event.clientX - rect.left) / rect.width - 0.5) * 2);
  el.style.setProperty("--hy", ((event.clientY - rect.top) / rect.height - 0.5) * 2);
}

function resetHero(event) {
  event.currentTarget.style.removeProperty("--hx");
  event.currentTarget.style.removeProperty("--hy");
}

export default function Templates({ guestMode = false }) {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { isAuthenticated, user, loginAsGuest } = useAuth();
  const copy = COPY[language === "es" ? "es" : "en"];
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [creatingId, setCreatingId] = useState(null);
  const searchRef = useRef(null);
  const railRef = useRef(null);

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
    [category]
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

  // La destacada solo se muestra sin filtro ni búsqueda; entonces no se repite
  // en la cuadrícula.
  const featured =
    category === "All" && !searching ? built.find((tpl) => tpl.id === FEATURED_ID) || built[0] : null;
  const gridItems = featured ? filtered.filter((tpl) => tpl.id !== featured.id) : filtered;

  const totalQuestions = built.reduce((sum, tpl) => sum + tpl.questionCount, 0);
  const maxQuestions = Math.max(1, ...built.map((tpl) => tpl.questionCount));
  const categoryCount = (cat) => (cat === "All" ? built.length : built.filter((tpl) => tpl.category === cat).length);

  const statTemplates = useCountUp(built.length);
  const statCategories = useCountUp(Math.max(0, TEMPLATE_CATEGORIES.length - 1));
  const statQuestions = useCountUp(totalQuestions);

  // «/» enfoca el buscador (salvo que ya se esté escribiendo en otro campo).
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Indicador deslizante de los filtros: se coloca bajo el botón activo y se
  // recoloca si cambia el ancho (idioma, contadores, redimensionado).
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return undefined;
    const place = () => {
      const active = rail.querySelector('[aria-pressed="true"]');
      if (!active) return;
      rail.style.setProperty("--ind-x", `${active.offsetLeft}px`);
      rail.style.setProperty("--ind-w", `${active.offsetWidth}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [category, language, built.length]);

  const applyTemplate = async (template) => {
    /* Se decide ANTES de la sesión anónima: un invitado edita en el sitio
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
      <header className="tp-hero" onPointerMove={trackHero} onPointerLeave={resetHero}>
        <span className="tp-hero-grid" aria-hidden="true" />
        <span className="tp-hero-glow tp-hero-glow--a" aria-hidden="true" />
        <span className="tp-hero-glow tp-hero-glow--b" aria-hidden="true" />
        <span className="tp-hero-shine" aria-hidden="true" />

        <div className="tp-hero-copy">
          <span className="tp-eyebrow">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            {copy.gallery}
          </span>
          <div className="flex items-center gap-3 mt-2">
            <span className="inline-grid h-10 w-10 place-items-center rounded-2xl border border-brand-200/60 bg-gradient-to-br from-brand-50 to-brand-100/50 text-brand-700 shadow-sm dark:border-brand-800/30 dark:from-brand-950/40 dark:to-brand-900/30 dark:text-white">
              <LayoutTemplate className="h-5 w-5" />
            </span>
            <h1 className="tp-title" style={{ fontFamily: "var(--font-display)" }}>
              {t("templates")}
            </h1>
          </div>
          <p className="tp-sub">{t("premiumTemplates")}</p>

          {/* Buscador: «/» lo enfoca desde cualquier punto de la página. */}
          <div className="tp-search">
            <Search className="tp-search-icon" aria-hidden="true" />
            <input
              ref={searchRef}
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
            {query ? (
              <button type="button" className="tp-search-clear" aria-label={copy.clear} onClick={() => setQuery("")}>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <kbd className="tp-kbd" aria-hidden="true">
                /
              </kbd>
            )}
          </div>

          <dl className="tp-stats">
            <div className="tp-stat">
              <dd>{statTemplates}</dd>
              <dt>{copy.statTemplates}</dt>
            </div>
            <div className="tp-stat">
              <dd>{statCategories}</dd>
              <dt>{copy.statCategories}</dt>
            </div>
            <div className="tp-stat">
              <dd>{statQuestions}</dd>
              <dt>{copy.statQuestions}</dt>
            </div>
          </dl>
        </div>

        {/* Fragmentos de formulario que flotan y siguen al cursor (decorativos). */}
        <div className="tp-fragments" aria-hidden="true">
          <div className="tp-frag tp-frag--rating" style={{ "--k": 1.2, "--dur": "7s" }}>
            <span className="tp-frag-label" />
            <span className="tp-stars">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} className={cn("h-4 w-4", i < 4 && "is-on")} strokeWidth={1.8} />
              ))}
            </span>
          </div>
          <div className="tp-frag tp-frag--field" style={{ "--k": 0.7, "--dur": "8.5s" }}>
            <span className="tp-frag-label" />
            <span className="tp-frag-input">
              <i />
            </span>
          </div>
          <div className="tp-frag tp-frag--toggle" style={{ "--k": 1.6, "--dur": "6.5s" }}>
            <span className="tp-frag-bar" />
            <span className="tp-toggle">
              <i />
            </span>
          </div>
          <div className="tp-frag tp-frag--nps" style={{ "--k": 0.9, "--dur": "9s" }}>
            <span className="tp-frag-label" />
            <span className="tp-nps">
              {Array.from({ length: 11 }, (_, i) => (
                <i key={i} className={i === 8 ? "is-on" : undefined} />
              ))}
            </span>
          </div>
        </div>
        {/* AI feature hidden - retained in code: the "Generate with AI" button used
            to live here (Sparkles → goAi → builderPath(..., { ai: true })). The
            AIGenerateModal is still mounted in Builder, but nothing in the UI can
            open it anymore. */}
      </header>

      {/* Category filter */}
      <div className="tp-toolbar">
        <div className="tp-filters" ref={railRef}>
          <span className="tp-ind" aria-hidden="true" />
          {TEMPLATE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={cn("tp-filter", category === cat && "is-active")}
            >
              {cat === "All" ? <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> : null}
              <span>{cat === "All" ? t("all") : t(`category_${cat.toLowerCase()}`)}</span>
              <span className="tp-filter-count" aria-hidden="true">
                {categoryCount(cat)}
              </span>
            </button>
          ))}
        </div>
        <span className="tp-results" aria-hidden="true">
          {copy.results(filtered.length)}
        </span>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {searching || category !== "All" ? copy.results(filtered.length) : ""}
      </p>

      {/* Destacada y rejilla: la MISMA coreografía en dos fases del filtro de
          formularios (FormsGrid/filterMotion). Al cambiar de categoría o
          buscar, lo que sale se funde en su sitio; tras el relevo entran las
          nuevas sin que ninguna tarjeta se solape con otra. */}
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
          const number = String(index + 1 + (featured ? 1 : 0)).padStart(2, "0");
          return (
            <article
              className="tp-card group"
              data-busy={busy ? "true" : undefined}
              style={{ "--i": index }}
              onPointerMove={trackCard}
              onPointerLeave={resetCard}
            >
              <span className="tp-card-spot" aria-hidden="true" />

              {/* Escenario cobalto: la vista previa asoma en una ventana. */}
              <div className="tp-stage" aria-hidden="true">
                <span className="tp-index">{number}</span>
                <span className="tp-stage-tag">{t(`template_${template.id}_category`)}</span>
                <span className="tp-stage-chip">
                  <ListChecks className="h-3 w-3" aria-hidden="true" />
                  {template.questionCount}
                </span>
                <div className="tp-window">
                  <div className="tp-window-bar">
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className="tp-window-body">
                    <TemplatePreview questions={template.questions} />
                  </div>
                </div>
              </div>

              <div className="tp-body">
                <div className="tp-head">
                  <span className="tp-gem">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <h3 className="tp-name" title={t(`template_${template.id}_name`)}>
                    {t(`template_${template.id}_name`)}
                  </h3>
                </div>

                <p className="tp-desc">{t(`template_${template.id}_description`)}</p>

                <div className="tp-foot">
                  <span className="tp-count">
                    <span className="tp-meter" aria-hidden="true">
                      <i style={{ width: `${Math.max(12, (template.questionCount / maxQuestions) * 100)}%` }} />
                    </span>
                    <span>
                      {template.questionCount} {t("questions")}
                    </span>
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="tp-cta"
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

/** Plantilla destacada: copia a la izquierda, escenario cobalto a la derecha. */
function FeaturedTemplate({ template, t, copy, busy, onUse }) {
  const Icon = ICONS[template.id] || FileText;
  return (
    <article
      className="tp-feature group"
      data-busy={busy ? "true" : undefined}
      onPointerMove={trackCard}
      onPointerLeave={resetCard}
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
          <Button variant="secondary" size="md" className="tp-cta tp-cta--solid" loading={busy} onClick={onUse}>
            {t("useTemplate")} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="tp-feature-stage" aria-hidden="true">
        <span className="tp-index tp-index--lg">01</span>
        <div className="tp-window tp-window--lg">
          <div className="tp-window-bar">
            <i />
            <i />
            <i />
          </div>
          <div className="tp-window-body">
            <TemplatePreview questions={template.questions} />
          </div>
        </div>
      </div>
    </article>
  );
}
