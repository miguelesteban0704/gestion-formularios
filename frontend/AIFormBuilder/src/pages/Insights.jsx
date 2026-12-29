import { lazy, Suspense, useEffect, useMemo, useState, useRef, useCallback } from "react";
import { toast } from "sonner";
import {
  ClipboardCheck,
  Eye,
  TrendingUp,
  Clock,
  Activity,
  Trophy,
  BarChart3,
  CalendarClock,
  MonitorSmartphone,
  LayoutTemplate,
} from "lucide-react";
import { insightsApi } from "../services/index.js";
import { ChartCard } from "../components/analytics/ChartCard.jsx";
import { Skeleton, EmptyState } from "../components/ui/Feedback.jsx";
import { ExportMenu } from "../components/analytics/ExportMenu.jsx";
import { formatDuration, parseDateOnly } from "../lib/utils.js";
import { InsightKpiGrid } from "../components/analytics/InsightKpis.jsx";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { insightKpiTint } from "../lib/kpiTint.js";
import { useRealtimeStats } from "../hooks/useRealtimeStats.js";
import { responsesDeltaNatural, translateDevices } from "../lib/statsWindow.js";
import { createRefreshScheduler } from "../lib/refreshScheduler.js";
/* Cabecera premium compartida del panel. Se importa con alias porque este
   archivo conserva su propio `PageHeader` exportado (lo usan otras páginas). */
import AuroraHeader from "./admin/PageHeader.jsx";

/* Los gráficos (Recharts) se cargan en diferido: los KPIs y la cabecera pintan
   sin esperar a descargarlos ni ejecutarlos, y cada chart entra con su
   esqueleto cuando su trozo llega. Son los mismos componentes de siempre,
   solo que fuera del camino crítico. */
const PrismHeatmap = lazy(() => import("../components/analytics/PrismHeatmap.jsx"));
const PrismAreaChart = lazy(() => import("../components/analytics/PrismAreaChart.jsx"));
const VolSeg = lazy(() =>
  import("../components/analytics/PrismAreaChart.jsx").then((m) => ({ default: m.VolSeg })),
);
const PrismDonut = lazy(() => import("../components/analytics/PrismDonut.jsx"));
const PrismTopForms = lazy(() => import("../components/analytics/PrismTopForms.jsx"));

/**
 * Agregado del panel del super_admin: diseño y datos del agregado público
 * (sin privados). La exportación es de cliente y parte del MISMO payload
 * que se enseña en pantalla.
 */
export default function Insights() {
  const { t } = useLanguage();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("Day");
  const inflightRef = useRef(null);

  /* Petición deduplicada: StrictMode (dev) y los avisos SSE casi seguidos ya
     no disparan descargas repetidas del mismo agregado. */
  const fetchInsights = useCallback(() => {
    if (inflightRef.current) return inflightRef.current;
    const run = (async () => {
      try {
        const d = await insightsApi.overview();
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
    fetchInsights().finally(() => setLoading(false));
  }, [isAuthenticated, authLoading, fetchInsights]);

  // SSE para actualización de stats generales en tiempo real (super_admin).
  // El `_fallbackPoll` (SSE caído) y el `_resync` (reconectar) SÍ refrescan:
  // son justo los caminos que evitaban que la pantalla quedara vieja.
  const insightsSchedulerRef = useRef(null);
  useEffect(() => {
    const scheduler = createRefreshScheduler(() => fetchInsights(), 900);
    insightsSchedulerRef.current = scheduler;
    return () => scheduler.dispose();
  }, [fetchInsights]);
  useRealtimeStats({
    general: true,
    onStatsUpdated: () => {
      insightsSchedulerRef.current?.trigger();
    },
  });

  const series = useMemo(
    () => bucketTimeline(data?.timeline || [], range, t),
    [data, range, t],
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
      <AuroraHeader
        id="insights-page-title"
        variant="bars"
        icon={BarChart3}
        title={t("insights")}
        description={t("performanceAllForms")}
      >
        <ExportMenu scope="overview" insights={data} />
      </AuroraHeader>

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
              <PrismTopForms data={topForms} total={stats.totalResponses || 0} />
            </Suspense>
          </ChartCard>
        </>
      )}
    </div>
  );
}

export function PageHeader({ icon: Icon, title, subtitle, right }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-brand-200/60 bg-gradient-to-br from-brand-50 to-brand-100/50 text-brand-700 shadow-sm backdrop-blur-sm dark:border-brand-800/30 dark:from-brand-950/40 dark:to-brand-900/30 dark:text-white">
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

/** Bucket a daily timeline into localized Day / Week / Month granularity. */
function bucketTimeline(timeline, gran, t) {
  if (!timeline.length) return [];
  if (gran === "Day") {
    return timeline.map((row) => ({
      label: parseDateOnly(row.date).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      count: row.count,
    }));
  }
  const start = parseDateOnly(timeline[0].date);
  const groups = new Map();
  for (const row of timeline) {
    const d = parseDateOnly(row.date);
    let key;
    let label;
    if (gran === "Week") {
      const wk = Math.floor((d - start) / (7 * 86_400_000));
      key = `w${wk}`;
      label = `${t("week")} ${wk + 1}`;
    } else {
      key = `${d.getFullYear()}-${d.getMonth()}`;
      label = d.toLocaleDateString(undefined, {
        month: "short",
        year: "2-digit",
      });
    }
    const g = groups.get(key) || { label, count: 0 };
    g.count += row.count;
    groups.set(key, g);
  }
  return [...groups.values()];
}
