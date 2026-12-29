import { lazy, Suspense, useEffect, useMemo, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  BarChart3,
  ClipboardCheck,
  Eye,
  TrendingUp,
  Clock,
  Activity,
  Trophy,
  CalendarClock,
  LayoutTemplate,
} from "lucide-react";
import { entityAdminApi } from "../../services/index.js";
import { ChartCard } from "../../components/analytics/ChartCard.jsx";
import { Skeleton, EmptyState } from "../../components/ui/Feedback.jsx";
import { ExportMenu } from "../../components/analytics/ExportMenu.jsx";
import { formatDuration, parseDateOnly } from "../../lib/utils.js";
import { InsightKpiGrid } from "../../components/analytics/InsightKpis.jsx";
import { insightKpiTint } from "../../lib/kpiTint.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { useRoleT } from "../../lib/roleI18n.js";
import { analyticsPath } from "../../lib/routes.js";
import PageHeader from "../admin/PageHeader.jsx";
import { useRealtimeStats } from "../../hooks/useRealtimeStats.js";
import { responsesDeltaNatural, translateDevices } from "../../lib/statsWindow.js";
import { createRefreshScheduler } from "../../lib/refreshScheduler.js";

/* Mismo diferido que en Insights: los KPIs pintan sin descargar Recharts. */
const PrismHeatmap = lazy(() => import("../../components/analytics/PrismHeatmap.jsx"));
const PrismAreaChart = lazy(() => import("../../components/analytics/PrismAreaChart.jsx"));
const VolSeg = lazy(() =>
  import("../../components/analytics/PrismAreaChart.jsx").then((m) => ({ default: m.VolSeg })),
);
const PrismDonut = lazy(() => import("../../components/analytics/PrismDonut.jsx"));
const PrismTopForms = lazy(() => import("../../components/analytics/PrismTopForms.jsx"));

/**
 * Estadísticas de la entidad del `entity_admin`: LA MISMA página que las
 * estadísticas del super_admin (mismos KPIs, mismos charts, misma
 * alineación), alimentada con el agregado real de SUS formularios
 * (`GET /api/admin/entity-stats`, que ya devuelve la forma del panel:
 * stats, timeline, heatmap, devices, topForms). Solo cambian el título,
 * el subtítulo y el destino de las filas (analítica scopeada a su slug).
 */
export default function EntityStats() {
  const { t, language } = useLanguage();
  const rt = useRoleT();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const entitySlug = user?.entity?.code || "";
  const entityId = user?.entityId;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("Day");
  const inflightRef = useRef(null);

  /* Petición deduplicada (StrictMode en dev y avisos SSE seguidos). */
  const fetchEntityStats = useCallback(() => {
    if (inflightRef.current) return inflightRef.current;
    const run = (async () => {
      try {
        const d = await entityAdminApi.entityStats();
        setData(d);
      } catch (e) {
        if (!e?.message?.includes("401")) toast.error(e.message);
      }
    })();
    inflightRef.current = run;
    run.finally(() => {
      if (inflightRef.current === run) inflightRef.current = null;
    });
    return run;
  }, []);

  useEffect(() => {
    // Sin sesión todo vacío: no se carga ningún dato
    if (authLoading) {
      setLoading(true);
      return;
    }
    if (!isAuthenticated) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchEntityStats().finally(() => setLoading(false));
  }, [isAuthenticated, authLoading, fetchEntityStats]);

  // SSE para actualización de stats de entidad en tiempo real (incluye el
  // fallback de polling y el resync al reconectar: refrescan, no se descartan).
  const entityStatsSchedulerRef = useRef(null);
  useEffect(() => {
    const scheduler = createRefreshScheduler(() => fetchEntityStats(), 900);
    entityStatsSchedulerRef.current = scheduler;
    return () => scheduler.dispose();
  }, [fetchEntityStats]);
  useRealtimeStats({
    entityId,
    onStatsUpdated: () => {
      entityStatsSchedulerRef.current?.trigger();
    },
  });

  const series = useMemo(
    () => bucketTimeline(data?.timeline || [], range),
    [data, range],
  );

  const responsesDelta = useMemo(
    () => responsesDeltaNatural(data?.timeline || []),
    [data],
  );

  // Traducir los nombres de navegador al idioma activo (incluye "Other" → "Otro")
  const devices = data?.devices || [];
  const translatedDevices = useMemo(
    () => translateDevices(devices, t),
    [devices, t]
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-8 lg:px-8">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-60" />
          <Skeleton className="h-60" />
        </div>
      </div>
    );
  }

  const stats = data?.stats || {};
  const topForms = (data?.topForms || []).filter((f) => Number(f.responses) > 0);

  // hasData usa el conteo real del servidor (fuente única de verdad),
  // no el contador desnormalizado que podría estar desfasado.
  const totalFromTimeline = (data?.timeline || []).reduce((s, x) => s + x.count, 0);
  const hasData = (stats.totalResponses ?? 0) > 0 || totalFromTimeline > 0;

  const kpis = [
    {
      icon: ClipboardCheck,
      label: t("responses"),
      value: stats.totalResponses ?? 0,
      delta: responsesDelta,
      accent: "teal",
    },
    {
      icon: Eye,
      label: t("totalViews"),
      value: (stats.totalViews ?? 0).toLocaleString(),
      sub: `${t("across")} ${stats.totalForms ?? 0} ${t("forms")}`,
      accent: "slate",
    },
    {
      icon: TrendingUp,
      label: t("conversion"),
      value: `${stats.conversion ?? 0}%`,
      sub: `${t("of")} ${(stats.totalViews ?? 0).toLocaleString()} ${t("views")}`,
      accent: "gold",
    },
    {
      icon: Clock,
      label: t("time"),
      value: formatDuration(stats.avgCompletionTime),
      sub: `${t("per")} ${t("response").toLowerCase()}`,
      accent: "violet",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8" style={{ "--kpi-tint": insightKpiTint(user) }}>
      <PageHeader
        id="entity-stats-title"
        variant="bars"
        icon={BarChart3}
        title={rt("entityStats")}
        description={rt("entityStatsDesc")}
      >
        <ExportMenu scope="overview" insights={data} />
      </PageHeader>

      {!hasData ? (
        <div className="kpi-glass-shell mt-6">
          <section className="kpi-glass-card flex flex-col p-6">
            <EmptyState
            icon={Activity}
            title={t("noResponses")}
            description={t("trendsDescription")}
            />
          </section>
        </div>
      ) : (
        <>
          {/* Row 1: KPI cards + heatmap — premium bento */}
          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            <InsightKpiGrid kpis={kpis} />

            <div className="lg:col-span-7">
              <ChartCard glass
                title={t("responsesByTime")}
                subtitle={t("whenSubmit")}
                icon={CalendarClock}
              >
                <Suspense fallback={<Skeleton className="h-[260px] w-full" />}>
                  <PrismHeatmap data={data?.heatmap || []} />
                </Suspense>
              </ChartCard>
            </div>
          </div>

          {/* Row 2: premium area + donut */}
          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <ChartCard glass
                title={t("responseVolume")}
                subtitle={t("submissionsOverTime")}
                icon={Activity}
                right={
                  <Suspense fallback={<span className="block h-9 w-44" aria-hidden="true" />}>
                    <VolSeg value={range} onChange={setRange} />
                  </Suspense>
                }
              >
                <Suspense fallback={<Skeleton className="h-[280px] w-full" />}>
                  <PrismAreaChart data={series} />
                </Suspense>
              </ChartCard>
            </div>

            <div className="lg:col-span-4">
              <ChartCard glass title={t("browserDistribution")} subtitle={t("whereResponsesCome")} icon={LayoutTemplate}>
                <Suspense fallback={<Skeleton className="h-[240px] w-full" />}>
                  <PrismDonut data={translatedDevices} />
                </Suspense>
              </ChartCard>
            </div>
          </div>

          {/* Formularios destacados — premium glass leaderboard */}
          <ChartCard glass className="mt-5" title={t("topForms")} subtitle={t("rankedResponses")} icon={Trophy}>
            <Suspense fallback={<Skeleton className="h-[220px] w-full" />}>
              <PrismTopForms
                data={topForms}
                total={stats.totalResponses || 0}
                onSelect={(f) => navigate(analyticsPath(language, String(f.id), entitySlug))}
              />
            </Suspense>
          </ChartCard>
        </>
      )}
    </div>
  );
}

/** Bucket a daily timeline into Day / Week / Month granularity. */
function bucketTimeline(timeline, gran) {
  if (!timeline.length) return [];
  if (gran === "Day") {
    return timeline.map((tl) => ({
      label: parseDateOnly(tl.date).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      count: tl.count,
    }));
  }
  const start = parseDateOnly(timeline[0].date);
  const groups = new Map();
  for (const tl of timeline) {
    const d = parseDateOnly(tl.date);
    let key;
    let label;
    if (gran === "Week") {
      const wk = Math.floor((d - start) / (7 * 86_400_000));
      key = `w${wk}`;
      label = `Wk ${wk + 1}`;
    } else {
      key = `${d.getFullYear()}-${d.getMonth()}`;
      label = d.toLocaleDateString(undefined, {
        month: "short",
        year: "2-digit",
      });
    }
    const g = groups.get(key) || { label, count: 0 };
    g.count += tl.count;
    groups.set(key, g);
  }
  return [...groups.values()];
}
