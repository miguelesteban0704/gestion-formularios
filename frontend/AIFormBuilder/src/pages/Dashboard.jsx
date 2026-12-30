import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useRealtimeStats } from "../hooks/useRealtimeStats.js";
import { isPublishedStatus } from "../lib/statsWindow.js";
import { createRefreshScheduler } from "../lib/refreshScheduler.js";
import { useForms } from "../hooks/useForms.js";
import {
  Plus,
  LayoutTemplate,
  FolderOpen,
  Globe,
  FileEdit,
  ClipboardCheck,
  Eye,
  TrendingUp,
  CheckCircle2,
  Link2,
  Lock,
  LayoutDashboard as LayoutDashboardIcon,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { Button } from "../components/ui/Button.jsx";
import { StatCard } from "../components/ui/Card.jsx";
import { FormsBrowser } from "../components/forms/FormsBrowser.jsx";
import { NavCard } from "../components/dashboard/NavCard.jsx";
import PageHeader from "./admin/PageHeader.jsx";

import { builderPath, SUPER_ADMIN_LOGIN_PATH, templatesPath } from "../lib/routes.js";
import { countFormVisibility } from "../lib/formVisibilityCounts.js";
import { useRoleT } from "../lib/roleI18n.js";
import { DoorOpenIcon } from "../components/ui/CategoryBadge.jsx";
import { accents } from "@/shared/styles/tokens";

const ACCENT = accents;

export default function Dashboard() {
  const { user, isAuthenticated } = useAuth();
  const { t, language } = useLanguage();
  const rt = useRoleT();
  const navigate = useNavigate();
  const [filter, setFilter] = useState("all");
  const listRef = useRef(null);

  /* Única carga del panel: la lista completa (activos y archivados) se pide
     una sola vez y alimenta a la vez los conteos de arriba y la rejilla de
     abajo (que filtra en cliente). Antes había dos peticiones —esta para
     las estadísticas y otra filtrada en `FormsBrowser`— y una segunda
     suscripción SSE que recargaba la suya; al mutar (borrar, duplicar…) el
     estado optimista del hook ya recalcula ambos sin volver a pedir nada. */
  const { forms: allForms, loading: formsLoading, reload, remove, duplicate, patch } = useForms({ includeArchived: true });

  // SSE: refresca la lista compartida (conteos y rejilla) sin recargar la
  // página, en silencio (sin skeleton ni conteos a cero). El canal `general`
  // cubre a todos los roles autenticados; el fallback de polling del hook y
  // el resync al reconectar TAMBIÉN refrescan (antes se descartaban).
  const dashboardSchedulerRef = useRef(null);
  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);
  useEffect(() => {
    const scheduler = createRefreshScheduler(() => reloadRef.current({ silent: true }), 900);
    dashboardSchedulerRef.current = scheduler;
    return () => scheduler.dispose();
  }, []);
  useRealtimeStats({
    general: true,
    onStatsUpdated: () => {
      dashboardSchedulerRef.current?.trigger();
    },
  });

  const counts = useMemo(() => {
    const active = allForms.filter((f) => !f.isArchived);
    return {
      total: active.length,
      published: active.filter((f) => isPublishedStatus(f.status)).length,
      draft: active.filter((f) => f.status === "draft").length,
      visibility: countFormVisibility(active),
      responses: active.reduce((s, f) => s + (f.responseCount || 0), 0),
      views: active.reduce((s, f) => s + (f.views || 0), 0),
    };
  }, [allForms]);

  const conversion = counts.views ? Math.round((counts.responses / counts.views) * 100) : 0;

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    return h < 12 ? t("goodMorning") : h < 18 ? t("goodAfternoon") : t("goodEvening");
  }, [t]);

  // Momento del día (mismos cortes que el saludo) para el astro de la cabecera.
  const timeOfDay = useMemo(() => {
    const h = new Date().getHours();
    return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
  }, []);
  const todayLabel = useMemo(
    () => new Date().toLocaleDateString(language === "es" ? "es" : "en", { weekday: "long", day: "numeric", month: "long" }),
    [language],
  );

  const jumpTo = (nextFilter) => {
    setFilter(nextFilter);
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
      {/* Sin `animate-page-enter`: el `motion.main` del layout ya anima la
          entrada (opacity/y) y anidar otra transición sobre el mismo subárbol
          obligaba a recomponer toda la página dos veces al montar. */}
      {/* Cabecera: saludo según la hora, fecha de hoy y resumen con los conteos
          que ya calcula el panel (sin textos nuevos que traducir). */}
      <PageHeader
        id="dashboard-title"
        variant="greet"
        tod={timeOfDay}
        icon={LayoutDashboardIcon}
        eyebrow={todayLabel}
        title={isAuthenticated ? `${greeting}, ${user?.name?.split(" ")[0]}!` : t("publicDashboard")}
        description={
          isAuthenticated
            ? `${counts.total} ${t("totalForms")} · ${counts.published} ${t("live")} · ${counts.responses} ${t("responses").toLowerCase()}`
            : undefined
        }
      >
        <Button onClick={() => isAuthenticated ? navigate(builderPath(language, "new", {}, user?.entity?.code)) : navigate(SUPER_ADMIN_LOGIN_PATH)} className="shadow-glow">
          <Plus className="h-4 w-4" /> {t("newForm")}
        </Button>
      </PageHeader>

      {/* Decorative card grid */}
      <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Sin `shadow-glow`: la insignia ya pasa por `card-surface`, que es
            quien pone la sombra y el glow del hover. Con las dos, ganaba una y
            el hover de la insignia se quedaba a medio hacer. */}
        <NavCard hero icon={FolderOpen} title={t("createForm")} description={t("createFormDescription")} onClick={() => isAuthenticated ? navigate(builderPath(language, "new", {}, user?.entity?.code)) : setAuthModalOpen(true)} />
        {/* AI feature hidden - retained in code: the "AI Generator" NavCard used to
            live here (Sparkles → builderPath(..., { ai: true })). The AIGenerateModal
            is still mounted in Builder, but nothing in the UI can open it anymore. */}
        <NavCard icon={LayoutTemplate} accent={ACCENT.gold} decor="c" title={t("templates")} description={t("templatesDescription")} onClick={() => isAuthenticated ? navigate(templatesPath(language, user?.entity?.code)) : navigate(SUPER_ADMIN_LOGIN_PATH)} />
        <NavCard icon={FolderOpen} accent={ACCENT.coral} decor="a" title={t("allForms")} description={t("allFormsDescription")} badge={`${counts.total} ${t("totalForms")}`} onClick={() => jumpTo("all")} />
        <NavCard icon={Globe} accent={ACCENT.blue} decor="e" title={t("published")} description={t("publishedDescription")} badge={`${counts.published} ${t("live")}`} onClick={() => jumpTo("published")} />
        <NavCard icon={FileEdit} accent={ACCENT.teal} decor="d" title={t("drafts")} description={t("draftsDescription")} badge={`${counts.draft} ${t("draftsCount")}`} onClick={() => jumpTo("draft")} />
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <StatCard
          icon={ClipboardCheck}
          label={t("responses")}
          value={counts.responses}
          tooltip={{
            title: t("responsesTooltipTitle"),
            description: t("responsesTooltipDescription"),
            items: [{ label: t("responseConversionResponses"), value: counts.responses }],
          }}
        />
        <StatCard
          icon={Eye}
          label={t("totalViews")}
          value={counts.views}
          tooltip={{
            title: t("viewsTooltipTitle"),
            description: t("viewsTooltipDescription"),
            items: [{ label: t("responseConversionViews"), value: counts.views }],
          }}
        />
        <StatCard
          icon={TrendingUp}
          label={t("responseConversionRate")}
          value={`${conversion}%`}
          tooltip={{
            title: t("responseConversionTooltipTitle"),
            description: t("responseConversionTooltipDescription"),
            items: [
              { label: t("responseConversionResponses"), value: counts.responses },
              { label: t("responseConversionViews"), value: counts.views },
              {
                label: t("responseConversionFormula"),
                value: counts.views
                  ? `${counts.responses} / ${counts.views} x 100`
                  : t("responseConversionNoViews"),
              },
              { label: t("responseConversionResult"), value: `${conversion}%` },
            ],
          }}
        />
        <StatCard
          icon={CheckCircle2}
          label={t("published")}
          value={counts.published}
          sublabel={`${counts.total} ${t("totalForms")}`}
          tooltip={{
            title: t("publishedTooltipTitle"),
            description: t("publishedTooltipDescription"),
            items: [
              { label: t("publishedForms"), value: counts.published },
              { label: t("totalForms"), value: counts.total },
            ],
          }}
        />
      </div>

      <section className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4" aria-label={t("formVisibility")}>
        <StatCard
          icon={DoorOpenIcon}
          label={rt("visibilityPublic")}
          value={counts.visibility.public}
        />
        <StatCard
          icon={Link2}
          label={rt("linkOnlyOne")}
          value={counts.visibility.unlisted}
        />
        <StatCard
          icon={Lock}
          label={rt("visibilityPrivate")}
          value={counts.visibility.private}
        />
      </section>

      {/* Forms list — solo se cargan formularios si hay sesión; sin autenticación permanece vacío */}
      <div className="mt-10">
        <FormsBrowser ref={listRef} filter={filter} onFilterChange={setFilter} publicOnly={false} forms={allForms} loading={formsLoading} remove={remove} duplicate={duplicate} patch={patch} />
      </div>
    </div>
  );
}
