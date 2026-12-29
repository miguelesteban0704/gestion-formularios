import { lazy, memo, Suspense, useEffect, useLayoutEffect, useMemo, useState, useCallback, useRef } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { useRealtimeResponses } from "../hooks/useRealtimeResponses.js";
import { useRealtimeStats } from "../hooks/useRealtimeStats.js";
import Inbox from "./Inbox.jsx";
import {
  ClipboardCheck,
  Eye,
  TrendingUp,
  CheckCircle2,
  Clock,
  BarChart3,
  Activity,
  Gauge as GaugeIcon,
  LayoutTemplate,
  CalendarDays,
  ShieldCheck,
} from "lucide-react";
import { formApi, responseApi } from "../services/index.js";
import { FormPageHeader } from "../components/forms/FormPageHeader.jsx";
import { KpiCard } from "../components/analytics/KpiCard.jsx";
import { ChartCard } from "../components/analytics/ChartCard.jsx";
import { Skeleton, EmptyState } from "../components/ui/Feedback.jsx";
import { RespondentCard } from "../components/responses/RespondentCard.jsx";
import { ExportMenu } from "../components/analytics/ExportMenu.jsx";
import { cn, formatDuration, parseDateOnly } from "../lib/utils.js";
import { CHART } from "../lib/charts.js";
import { translateDevices } from "../lib/statsWindow.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { insightKpiTint } from "../lib/kpiTint.js";

/* Gráficos y desglose en diferido: cabecera y KPI pintan sin esperar a
   Recharts/Framer; cada pieza entra con su esqueleto cuando llega su trozo.
   Los encuestados IDP ya vienen en el payload de analítica (`respondents`),
   así que la página ya no descarga la lista completa de respuestas solo
   para montar dispositivos y tarjetas. */
const PrismVolumeChart = lazy(() => import("../components/analytics/PrismVolumeChart.jsx"));
const PrismDonut = lazy(() => import("../components/analytics/PrismDonut.jsx"));
const PrismGauge = lazy(() => import("../components/analytics/PrismGauge.jsx"));
const PrismColumnBars = lazy(() => import("../components/analytics/PrismColumnBars.jsx"));
const Funnel = lazy(() =>
  import("../components/analytics/Funnel.jsx").then((m) => ({ default: m.Funnel })),
);
const QuestionChart = lazy(() =>
  import("../components/analytics/QuestionChart.jsx").then((m) => ({ default: m.QuestionChart })),
);

/* Días en el orden de la semana que usa el gráfico (lunes primero). Las
   etiquetas salen de `t()` para respetar el idioma activo. */
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/* Relevo «Estadísticas ⇄ Respuestas» sin tirones ni remontajes:
   - Ambos paneles conservan SIEMPRE la misma caja (`absolute inset-x-0 top-0`)
     y NUNCA cambian `inert`, `visibility` ni `pointer-events`. Esas tres cosas
     son heredadas (o invalidan estilos descendientes en Blink): cambiar `inert`
     por sí solo recalculaba ~100 ms de estilos en >2.200 nodos.
   - El panel entrante se hace `content-visibility: visible` y entra con un
     fundido WAAPI de `opacity` + `translate3d` (240 ms). El saliente se funde a
     opacidad 0 en 150 ms y SOLO AL TERMINAR recibe `content-visibility: hidden`,
     que retira sus descendientes de tab-order, lectores de pantalla y pintado
     SIN desmontar su DOM ni medir 0×0 (Recharts conserva sus SVG y `.ix-row`
     no repite su animación de entrada). Su propia caja deja de recibir clics
     con `pointer-events: none` desde el primer instante del cambio.
   - Las animaciones WAAPI no usan `fill: "forwards"`: al acabar queda el estilo
     en línea de reposo y el navegador libera la capa promovida. */
/* Referencias constantes: React compara `prevProps.style === nextProps.style`
   y NO vuelve a escribir `style` en los re-renders de `view`, así que las
   mutaciones imperativas del crossfade no se pisan nunca. */
const STATS_PANEL_INITIAL_STYLE = {
  contentVisibility: "visible",
  opacity: 1,
  containIntrinsicSize: "auto 1200px",
  transition: "none",
  pointerEvents: "auto",
};
const RESPONSES_PANEL_INITIAL_STYLE = {
  contentVisibility: "hidden",
  opacity: 0,
  containIntrinsicSize: "auto 1200px",
  transition: "none",
  pointerEvents: "none",
};

function syncTabPanels({
  stage,
  statsPanel,
  responsesPanel,
  view,
  previousView,
  switchTokenRef,
  animsRef,
}) {
  if (!stage || !statsPanel) return;
  const active = view === "responses" ? responsesPanel : statsPanel;
  const inactive = view === "responses" ? statsPanel : responsesPanel;
  if (!active) return;

  const reducedMotion =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  /* Montaje inicial o montaje diferido de Inbox en segundo plano sin cambiar
     de pestaña: dejar cada panel en su estado de reposo antes del primer
     pintado (sin fundido ni deslizamiento). */
  if (previousView === view) {
    if (!stage.style.height) {
      stage.style.height = `${active.offsetHeight}px`;
    }
    active.style.pointerEvents = "auto";
    if (active.style.contentVisibility !== "visible") {
      active.style.contentVisibility = "visible";
    }
    if (inactive) {
      inactive.style.contentVisibility = "hidden";
      inactive.style.opacity = "0";
      inactive.style.transform = "none";
      inactive.style.pointerEvents = "none";
    }
    return;
  }

  // Leer el estado visual EN CURSO antes de cancelar animaciones previas: un
  // clic rápido en sentido contrario continúa desde la opacidad y posición
  // exactas en ese instante, sin saltos ni parpadeos.
  const wasVisible = active.style.contentVisibility === "visible";
  const curComputed = wasVisible ? window.getComputedStyle(active) : null;
  const prevComputed = inactive ? window.getComputedStyle(inactive) : null;

  const token = ++switchTokenRef.current;
  for (const a of animsRef.current) a.cancel();
  animsRef.current = [];

  // Hit-testing: `content-visibility: hidden` solo oculta los DESCENDIENTES;
  // la caja del propio panel sigue recibiendo clics. El inactivo pierde los
  // eventos de puntero desde el instante 0 (incluso durante los 150 ms en que
  // su contenedor sigue visible para fundirse) y el entrante los recupera ya.
  active.style.contentVisibility = "visible";
  active.style.pointerEvents = "auto";
  if (inactive) inactive.style.pointerEvents = "none";
  const targetHeight = active.offsetHeight;

  if (reducedMotion || typeof active.animate !== "function") {
    stage.style.transition = "none";
    stage.style.height = `${targetHeight}px`;
    active.style.opacity = "1";
    active.style.transform = "none";
    if (inactive) {
      inactive.style.contentVisibility = "hidden";
      inactive.style.opacity = "0";
      inactive.style.transform = "none";
    }
    return;
  }

  const startOpacity = curComputed ? Number(curComputed.opacity) : 0;
  const rawTransform = curComputed?.transform;
  const startTransform = !rawTransform || rawTransform === "none"
    ? "translate3d(0, 0, 0)"
    : rawTransform;
  const prevOpacity = prevComputed ? Number(prevComputed.opacity) : 1;

  stage.style.transition = "height 260ms cubic-bezier(0.23, 1, 0.32, 1)";
  stage.style.height = `${targetHeight}px`;

  active.style.opacity = "1";
  active.style.transform = "none";
  const fadeIn = active.animate(
    [
      { opacity: startOpacity, transform: startTransform },
      { opacity: 1, transform: "translate3d(0, 0, 0)" },
    ],
    { duration: 240, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
  );

  const running = [fadeIn];
  if (inactive) {
    inactive.style.contentVisibility = "visible";
    inactive.style.opacity = "0";
    inactive.style.transform = "none";
    const fadeOut = inactive.animate(
      [{ opacity: prevOpacity }, { opacity: 0 }],
      { duration: 150, easing: "ease-out" },
    );
    running.push(fadeOut);
    fadeOut.finished
      .then(() => {
        // Si hubo otro clic antes de acabar, el relevo nuevo ya gobierna ambos paneles.
        if (switchTokenRef.current === token) {
          inactive.style.contentVisibility = "hidden";
        }
      })
      .catch(() => {});
  }
  animsRef.current = running;
}

export default function Analytics() {
  const { id } = useParams();
  const { user } = useAuth();
  const kpiTint = insightKpiTint(user);
  const [form, setForm] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("stats");
  /* «Respuestas» se monta UNA vez (precargada en reposo tras cargar stats o al
     primer clic si aún no montó) y desde entonces vive oculta con
     `content-visibility: hidden`: ni vuelve a pedir /inbox ni vuelve a abrir
     otro EventSource ni parpadea su estado de carga al alternar. */
  const [mountResponses, setMountResponses] = useState(false);
  const statsPanelRef = useRef(null);
  const responsesPanelRef = useRef(null);
  const stageRef = useRef(null);
  const prevViewRef = useRef(view);
  const viewRef = useRef(view);
  const animsRef = useRef([]);
  const switchTokenRef = useRef(0);
  const inflightRef = useRef(null);

  const handleViewChange = useCallback((nextView) => {
    if (nextView === "responses") setMountResponses(true);
    setView(nextView);
  }, []);

  // Precargar Inbox en tiempo ocioso una vez pintadas las estadísticas, para
  // que incluso la PRIMERA visita a «Respuestas» no monte ~1800 nodos en el clic.
  useEffect(() => {
    if (loading || !analytics || mountResponses) return undefined;
    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(() => setMountResponses(true), { timeout: 1600 });
      return () => window.cancelIdleCallback?.(idleId);
    }
    const timerId = window.setTimeout(() => setMountResponses(true), 900);
    return () => window.clearTimeout(timerId);
  }, [loading, analytics, mountResponses]);

  useLayoutEffect(() => {
    viewRef.current = view;
    syncTabPanels({
      stage: stageRef.current,
      statsPanel: statsPanelRef.current,
      responsesPanel: responsesPanelRef.current,
      view,
      previousView: prevViewRef.current,
      switchTokenRef,
      animsRef,
    });
    prevViewRef.current = view;
  }, [view, mountResponses, loading]);

  // La altura del escenario acompaña al panel activo cuando cambia su contenido
  // (tarjetas diferidas al hacer scroll, filtros/filas de Bandeja, ancho, idioma).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      const active = viewRef.current === "responses" ? responsesPanelRef.current : statsPanelRef.current;
      if (!active) return;
      const h = active.offsetHeight;
      if (h > 0 && stage.style.height !== `${h}px`) {
        stage.style.height = `${h}px`;
      }
    });
    if (statsPanelRef.current) ro.observe(statsPanelRef.current);
    if (responsesPanelRef.current) ro.observe(responsesPanelRef.current);
    return () => ro.disconnect();
  }, [loading, mountResponses]);

  // Cancelar animaciones propias al desmontar la página.
  useEffect(
    () => () => {
      switchTokenRef.current += 1;
      for (const a of animsRef.current) a.cancel();
      animsRef.current = [];
    },
    [],
  );

  // Elemento memoizado: al alternar `view` React no reconcilia nada dentro de Inbox.
  const inboxNode = useMemo(() => <Inbox formId={id} embedded />, [id]);

  /* Una sola petición de analítica en curso: los eventos SSE de respuestas y
     de estadísticas pueden llegar casi a la vez y antes disparaban dos
     descargas idénticas del mismo agregado. */
  const fetchAnalytics = useCallback(() => {
    if (inflightRef.current) return inflightRef.current;
    const run = (async () => {
      try {
        const a = await responseApi.analytics(id);
        setAnalytics(a);
      } catch (e) {
        const status = e?.response?.status || e?.status;
        if (status === 429) return;
        if (!e?.message?.includes("401")) toast.error(e.message);
      }
    })();
    inflightRef.current = run;
    run.finally(() => {
      if (inflightRef.current === run) inflightRef.current = null;
    });
    return run;
  }, [id]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    // Carga principal: formulario + analítica en paralelo. El payload de
    // analítica ya incluye dispositivos agregados y la lista lean de
    // encuestados IDP; no se descarga la lista completa de respuestas.
    Promise.all([formApi.get(id), responseApi.analytics(id)])
      .then(([f, a]) => {
        if (!alive) return;
        setForm(f);
        setAnalytics(a);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [id]);

  const lastAnalyticsUpdate = useRef(0);
  const refreshAnalytics = useCallback(() => {
    const now = Date.now();
    if (now - lastAnalyticsUpdate.current < 900) return;
    lastAnalyticsUpdate.current = now;
    fetchAnalytics();
  }, [fetchAnalytics]);
  useRealtimeResponses(id, {
    onCreated: refreshAnalytics,
    onDeleted: refreshAnalytics,
  });

  // SSE para actualización de stats en tiempo real. El fallback `_fallbackPoll`
  // y el `_resync` al reconectar también refrescan (antes se descartaban y la
  // página quedaba vieja si el EventSource se caía).
  useRealtimeStats({
    formId: id,
    onStatsUpdated: () => {
      refreshAnalytics();
    },
  });

  if (loading) {
    return (
      <div>
        <div className="h-32 border-b border-default bg-surface" />
        <div className="mx-auto max-w-7xl space-y-4 px-4 py-8 lg:px-8">
          <Skeleton className="h-24" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-app">
      <FormPageHeader
        form={form}
        activeView={view}
        onViewChange={handleViewChange}
        right={
          /* ExportMenu permanece montado y solo se hace invisible en
             «Respuestas»: su hueco se conserva y la barra de pestañas no se
             desplaza ni un píxel al cambiar de pestaña. */
          <span
            className={cn("inline-flex", view !== "stats" && "invisible pointer-events-none")}
            aria-hidden={view !== "stats"}
          >
            <ExportMenu scope="form" form={form} analytics={analytics} />
          </span>
        }
      />

      {/* Ambos paneles permanecen montados con caja absoluta FIJA y ocultos con
          `content-visibility: hidden` (sin `display: none`, sin `visibility` y
          sin `inert`, que recalcularían estilos de miles de nodos o desmontarían
          los SVG de Recharts). El `style` de posición/animación lo gobierna el
          efecto imperativo para que React no escriba `contentVisibility` en el
          commit y corte el fundido de salida. */}
      <div ref={stageRef} className="relative" style={{ overflow: "clip" }}>
        {mountResponses && (
          <div
            ref={responsesPanelRef}
            className="absolute inset-x-0 top-0 mx-auto max-w-7xl px-4 py-8 lg:px-8"
            style={RESPONSES_PANEL_INITIAL_STYLE}
          >
            {inboxNode}
          </div>
        )}

        <div
          ref={statsPanelRef}
          className="absolute inset-x-0 top-0 mx-auto max-w-7xl px-4 py-8 lg:px-8"
          style={{ ...STATS_PANEL_INITIAL_STYLE, "--kpi-tint": kpiTint }}
        >
          <StatsBody analytics={analytics} form={form} />
        </div>
      </div>
    </div>
  );
}

/* Cuerpo de «Estadísticas» memoizado: recibe solo `analytics` y `form` (cuyas
   referencias no cambian al alternar pestañas) y lee `t` por contexto. Así,
   al pulsar «Respuestas» / «Estadísticas», React no vuelve a renderizar
   ninguna tarjeta KPI ni ningún gráfico Recharts. */
const StatsBody = memo(function StatsBody({ analytics, form }) {
  const { t } = useLanguage();
  const stats = analytics?.stats || {};

  // Daily series + running cumulative.
  const timeline = useMemo(() => {
    let run = 0;
    return (analytics?.timeline || []).map((t) => {
      run += t.count;
      return {
        ...t,
        day: parseDateOnly(t.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        cumulative: run,
      };
    });
  }, [analytics]);

  // Submissions by weekday. `t.date` es una fecha sin hora: se parsea a
  // mediodía local para que el día de la semana no se desplace por UTC.
  const weekday = useMemo(() => {
    const counts = Array(7).fill(0);
    (analytics?.timeline || []).forEach((entry) => {
      counts[parseDateOnly(entry.date).getDay()] += entry.count;
    });
    return [1, 2, 3, 4, 5, 6, 0].map((i) => ({ day: t(DAY_KEYS[i]), count: counts[i] }));
  }, [analytics, t]);

  // Device breakdown: agregado directo del backend (sin lista completa),
  // con las etiquetas de navegador resueltas al LanguageContext («Other»
  // → «Otro») igual que en Insights/EntityStats y en la exportación.
  const devices = useMemo(
    () => translateDevices(analytics?.devices || [], t),
    [analytics, t]
  );

  // Identidades verificadas por el IDP: una por `sub`, ya resueltas en el
  // backend y viajando en este mismo payload.
  const idpRespondents = analytics?.respondents || [];
  const questions = analytics?.questions || [];
  const hasData = stats.totalResponses > 0;
  const answerableQuestions = (form?.questions || []).filter(
    (question) => !["section", "heading", "paragraph", "image", "message"].includes(question.type)
  ).length;

  return (
    <>
        <div className="mb-4 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold tracking-wide text-emerald-700 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> {t("liveBadge")} · {stats.totalResponses ?? 0} {t("responsesExact")}
          </span>
          <span className="text-xs text-muted">{t("autoUpdateResponses")}</span>
        </div>
        {/* KPIs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-5">
          <KpiCard icon={ClipboardCheck} label={t("responses")} value={stats.totalResponses ?? 0} accent="brand" spark={timeline} tooltip={{
            title: t("responsesTooltipTitle"), description: t("responsesTooltipDescription"),
            items: [{ label: t("responseConversionResponses"), value: stats.totalResponses ?? 0 }],
          }} />
          <KpiCard icon={Eye} label={t("totalViews")} value={stats.views ?? 0} accent="slate" tooltip={{
            title: t("viewsTooltipTitle"), description: t("viewsTooltipDescription"),
            items: [{ label: t("responseConversionViews"), value: stats.views ?? 0 }],
          }} />
          <KpiCard icon={TrendingUp} label={t("responseConversionRate")} value={`${stats.conversionRate ?? 0}%`} accent="gold" progress={stats.conversionRate} tooltip={{
            title: t("responseConversionTooltipTitle"), description: t("responseConversionTooltipDescription"),
            items: [
              { label: t("responseConversionResponses"), value: stats.totalResponses ?? 0 },
              { label: t("responseConversionViews"), value: stats.views ?? 0 },
              { label: t("responseConversionFormula"), value: stats.views ? `${stats.totalResponses} / ${stats.views} x 100` : t("responseConversionNoViews") },
              { label: t("responseConversionResult"), value: `${stats.conversionRate ?? 0}%` },
            ],
          }} />
          <KpiCard icon={CheckCircle2} label={t("completion")} value={`${stats.completionRate ?? 0}%`} accent="green" progress={stats.completionRate} tooltip={{
            title: t("completionTooltipTitle"), description: t("completionTooltipDescription"),
            items: [
              { label: t("responseConversionResponses"), value: stats.totalResponses ?? 0 },
              { label: t("completionQuestions"), value: answerableQuestions },
              { label: t("responseConversionResult"), value: `${stats.completionRate ?? 0}%` },
            ],
          }} />
          <KpiCard icon={Clock} label={t("time")} value={formatDuration(stats.avgCompletionTime)} accent="slate" tooltip={{
            title: t("timeTooltipTitle"), description: t("timeTooltipDescription"),
            items: [
              { label: t("responseConversionResponses"), value: stats.totalResponses ?? 0 },
              { label: t("averageTime"), value: formatDuration(stats.avgCompletionTime) },
            ],
          }} />
        </div>

        {!hasData ? (
          <div className="kpi-glass-shell mt-6">
            <section className="kpi-glass-card flex flex-col p-6">
              <EmptyState
                icon={BarChart3}
                title={t("noAnalytics")}
                description={t("trendsDescription")}
              />
            </section>
          </div>
        ) : (
          <>
            {/* Bento row 1: timeline + completion gauge */}
            <div className="mt-5 grid gap-5 lg:grid-cols-12">
              <ChartCard glass
                className="lg:col-span-8"
                title={t("responseVolume")}
                subtitle={t("dailySubmissions")}
                icon={Activity}
                right={
                  <div className="hidden items-center gap-2 sm:flex">
                    <Legend color={CHART.teal} label={t("daily")} />
                    <Legend color={CHART.gold} label={t("cumulative")} />
                  </div>
                }
              >
                <Suspense fallback={<Skeleton className="h-[280px] w-full" />}>
                  <PrismVolumeChart data={timeline} />
                </Suspense>
              </ChartCard>

              <ChartCard glass className="lg:col-span-4" title={t("completionRate")} subtitle={t("avgAnswered")} icon={GaugeIcon} bodyClass="flex flex-col justify-center">
                <Suspense fallback={<Skeleton className="h-[190px] w-full" />}>
                  <PrismGauge value={stats.completionRate ?? 0} label={t("completed")} />
                </Suspense>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 text-center">
                  <MiniStat label={t("time")} value={formatDuration(stats.avgCompletionTime)} />
                  <MiniStat label={t("conversion")} value={`${stats.conversionRate ?? 0}%`} />
                </div>
              </ChartCard>
            </div>

            {/* Bento row 2: funnel + device + weekday. Bajo el pliegue:
                `content-visibility:auto` salta su layout/pintura hasta que
                entra en pantalla (con reserva de alto), en vez de pintar
                los tres charts —con sus animaciones vivas— al cargar. */}
            <div className="mt-5 grid gap-5 lg:grid-cols-3 [content-visibility:auto] [contain-intrinsic-size:auto_340px]">
              <Suspense fallback={<Skeleton className="h-[280px] w-full rounded-[22px]" />}>
                <Funnel views={stats.views} responses={stats.totalResponses} completionRate={stats.completionRate} />
              </Suspense>

              <ChartCard glass title={t("browserDistribution")} subtitle={t("browserUsed")} icon={LayoutTemplate}>
                {devices.length ? (
                  <Suspense fallback={<Skeleton className="h-[240px] w-full" />}>
                    <PrismDonut data={devices} />
                  </Suspense>
                ) : (
                  <p className="py-8 text-center text-sm text-muted">{t("noDeviceData")}</p>
                )}
              </ChartCard>

              <ChartCard glass title={t("busiestDays")} subtitle={t("submissionsWeekday")} icon={CalendarDays}>
                <Suspense fallback={<Skeleton className="h-[260px] w-full" />}>
                  <PrismColumnBars data={weekday} />
                </Suspense>
              </ChartCard>
            </div>

            {/* Encuestados verificados por el IDP (solo formularios privados) */}
            {idpRespondents.length > 0 && (
              <section className="mt-9 [content-visibility:auto] [contain-intrinsic-size:auto_320px]">
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300">
                    <ShieldCheck className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold text-fg">{t("idpRespondents")}</h2>
                    <p className="text-sm text-muted">{t("idpRespondentsSubtitle")}</p>
                  </div>
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted">{idpRespondents.length}</span>
                </div>
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {idpRespondents.map((r) => (
                    <RespondentCard key={r._id} response={r} />
                  ))}
                </div>
              </section>
            )}

            {/* Per-question */}
            <div className="mb-3 mt-9 flex items-center gap-3">
              <h2 className="text-lg font-semibold text-fg">{t("questionBreakdown")}</h2>
              <div className="relative flex items-center gap-2">
                <span className="relative flex items-center justify-center min-w-[2.5rem] h-7 rounded-xl border border-brand-500/20 bg-gradient-to-br from-brand-500/10 to-brand-500/5 px-3 text-sm font-bold tabular-nums text-brand-600 dark:text-brand-400 shadow-[0_0_12px_rgba(6,182,212,0.15)] transition-[border-color,box-shadow] duration-300 hover:border-brand-500/40 hover:shadow-[0_0_20px_rgba(6,182,212,0.25)]">
                  {questions.length}
                </span>
                <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-widest text-muted">{t("questions")}</span>
              </div>
            </div>
            {questions.length === 0 ? (
              <p className="text-sm text-muted">{t("noAnswerableQuestions")}</p>
            ) : (
              <div className="grid gap-5 lg:grid-cols-2">
                {questions.map((q) => (
                  <DeferredQuestion key={q.id} question={q} />
                ))}
              </div>
            )}
          </>
        )}
    </>
  );
});

/* Una tarjeta del desglose NO se monta hasta que su hueco se acerca a la
   pantalla (margen de 900px): con una docena de preguntas × ~6 filas de
   tubo, montarlas todas al cargar era buena parte del tiempo hasta el
   primer pintado útil y del jank al empezar a bajar. Mientras tanto
   ocupa su esqueleto (el mismo del Suspense) y, una vez montada, el
   contenedor sigue con `content-visibility:auto` para que lo ya
   montado fuera de pantalla no se repinte en cada frame de scroll.
   Sin IntersectionObserver (navegador viejo / SSR), se monta al instante. */
function DeferredQuestion({ question }) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (show) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShow(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin: "900px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [show]);
  return (
    <div
      ref={ref}
      className="h-full [content-visibility:auto] [contain-intrinsic-size:auto_340px]"
    >
      {show ? (
        <Suspense fallback={<Skeleton className="h-[260px] w-full rounded-[22px]" />}>
          <QuestionChart question={question} className="h-full" />
        </Suspense>
      ) : (
        <Skeleton className="h-[260px] w-full rounded-[22px]" />
      )}
    </div>
  );
}

function Legend({ color, label }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50/90 px-3 py-1 text-[11px] font-bold tracking-wide text-slate-600 shadow-sm dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300">
      <span className="h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
      {label}
    </span>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-xl border border-default bg-surface-2/60 px-3 py-2.5">
      <p className="text-base font-bold tabular-nums text-fg [font-family:'Space_Grotesk',ui-monospace,monospace] dark:[text-shadow:0_0_16px_rgba(103,232,249,0.3)]">
        {value}
      </p>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted">{label}</p>
    </div>
  );
}
