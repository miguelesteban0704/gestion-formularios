import { Star, MessageSquareText, Quote } from "lucide-react";
import { ChartCard } from "./ChartCard.jsx";
import { PrismBars } from "./PrismBars.jsx";
import { FluidTube } from "./FluidTube.jsx";
import { cursorPointerProps } from "./cursorVars.js";
import { Tooltip } from "../ui/Tooltip.jsx";
import { FIELD_DEFS } from "../../lib/fieldTypes.js";
import { localizedStoredLabel } from "../../lib/i18n.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useTheme } from "../../hooks/useTheme.js";

/* Color primordial: #001EFE (azul brillante). light para fondos/brillos,
   deep para profundidad/sombras. Se usa en TODO el desglose de preguntas. */
const PRIMORDIAL = "#001EFE";
const PRIMORDIAL_LIGHT = "#6b9cff";
const PRIMORDIAL_DEEP = "#0015c2";
const PRIMORDIAL_PAL = { light: PRIMORDIAL_LIGHT, base: PRIMORDIAL, deep: PRIMORDIAL_DEEP };

/* «Sin responder» como fila neutra del desglose: tono claro del mismo
   primordial para que no compita con las filas de datos. */
const MUTED_PAL = { light: "#9db2ff", base: PRIMORDIAL, deep: PRIMORDIAL_DEEP };

/* Paleta de un solo color primordial para PrismBars (desglose numérico):
   todas las filas comparten el mismo color primordial. */
const PRIMORDIAL_PALETTE = [PRIMORDIAL_PAL];

/**
 * Renders the right visualization for one question's analytics.
 * Mismo diseño que el chart de conversión/finalización (Funnel) en todo el
 * desglose numérico:
 *  · opciones/escalas → PrismBars (cápsulas de cristal con tubo de fluido)
 *  · Clasificación por escala → FluidTube con la media normalizada
 *  · Matriz Likert → FluidTube con el reparto apilado por columna
 *  · texto libre → tarjetas de vidrio con comilla (sin dato que medir)
 * Ya no hay donut en el desglose: era el único chart de la página con otro
 * diseño, y dos opciones se leen igual o mejor como dos tubos.
 *
 * El total que encabeza cada tarjeta es el de respuestas reales de esa pregunta
 * (`total`: cuántas la contestaron), no el total de la encuesta (`responses`),
 * de modo que el subtítulo refleje cuántas personas respondieron realmente y
 * excluya a las que la dejaron en blanco (`skipped`).
 */
export function QuestionChart({ question, className }) {
  const { t } = useLanguage();
  const def = FIELD_DEFS[question.type];
  const Icon = def?.icon || MessageSquareText;
  const typeKey = `field_${question.type}`;
  const typeLabel = t(typeKey) !== typeKey ? t(typeKey) : def?.label || question.type;
  /* Si la etiqueta de la pregunta sigue siendo un valor por defecto (en
     inglés, «Province», o en español de plantilla, «Provincia»/«Edad»/
     «¿Cuál es su género?»), se muestra su forma localizada de
     LanguageContext. Así el desglose no presenta textos fijos en otro
     idioma; una pregunta redactada por la persona se respeta tal cual. */
  const title = localizedStoredLabel(question.label, question.type, t);
  /* Total de respuestas REALES de esta pregunta (quienes la contestaron), no el
     total de la encuesta. El subtítulo debe reflejar cuántas personas respondieron
     realmente esta pregunta, excluyendo a las que la dejaron en blanco. */
  const surveyTotal = Number(question.total) || 0;

  /* Dato de la estrella del encabezado (presente en TODAS las tarjetas):
     la puntuación media cuando la pregunta es numérica —`average` del
     backend en ratings/número/Matriz; en Clasificación por escala se
     pondera desde el desglose porque su payload no trae media global— y,
     en el resto de tipos, el total de personas que respondieron la
     pregunta. El tooltip explica cuál de los dos es en cada caso. */
  const weightedAverage =
    question.type === "importancia"
      ? (() => {
          const rows = (question.breakdown || []).filter(
            (d) => Number(d.count) > 0 && d.averageScore != null,
          );
          const n = rows.reduce((s, d) => s + Number(d.count), 0);
          if (!n) return null;
          const sum = rows.reduce(
            (s, d) => s + Number(d.averageScore) * Number(d.count),
            0,
          );
          return Number((sum / n).toFixed(2));
        })()
      : null;
  const starAverage = question.average != null ? question.average : weightedAverage;
  const starValue = starAverage != null ? starAverage : surveyTotal;

  return (
    <ChartCard
      glass
      className={className}
      icon={Icon}
      title={title}
      subtitle={`${surveyTotal} ${(surveyTotal === 1 ? t("response") : t("responses")).toLowerCase()} · ${typeLabel}`}
      right={
        <Tooltip
          side="top"
          align="end"
          maxWidth={240}
          content={
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider opacity-60">
                {t("scaleInfoTitle")}
              </p>
              <div className="flex gap-2 text-xs leading-snug">
                <span className="w-8 shrink-0 text-right font-bold tabular-nums">
                  {starValue}
                </span>
                <span className="opacity-90">
                  {starAverage != null ? t("starAvgInfo") : t("starTotalInfo")}
                </span>
              </div>
            </div>
          }
        >
          <div className="flex cursor-help items-center gap-1.5 rounded-xl border border-amber-200/70 bg-amber-50 px-2.5 py-1.5 text-sm font-bold text-amber-600 shadow-sm dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-300">
            <Star className="h-3.5 w-3.5 fill-current" />
            {starValue}
          </div>
        </Tooltip>
      }
    >
      <QuestionBody question={question} />
    </ChartCard>
  );
}

function QuestionBody({ question }) {
  const { t } = useLanguage();
  const skipped = Math.max(0, Number(question.skipped) || 0);

  /* ── Free-text samples (el backend devuelve todas; aquí mostramos todas) ── */
  if (question.samples) {
    const hasSamples = question.samples.length > 0;
    if (!hasSamples && skipped === 0) return <Empty />;
    return (
      <div className="space-y-2">
        {question.samples.map((s, i) => (
          <div
            key={i}
            className="group relative overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-2.5 text-sm text-slate-700 shadow-sm transition-[border-color,box-shadow,color] hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-200 dark:hover:border-slate-700"
          >
            <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-slate-400/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100 dark:via-white/25" />
            <Quote className="absolute right-3 top-2 h-5 w-5 rotate-180 text-slate-300/70 transition-colors group-hover:text-amber-300/70 dark:text-slate-700" />
            <span className="relative">{s}</span>
          </div>
        ))}
        {/* «Sin responder» como una entrada más del mismo desglose (tarjeta de
           vidrio igual que el resto de respuestas), nunca como texto aparte. */}
        {skipped > 0 && (
          <div
            key="__skipped__"
            className="relative overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-2.5 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-800/40"
          >
            <div className="flex items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{
                  background: "linear-gradient(135deg, #cbd5e1, #94a3b8)",
                  boxShadow: "0 0 10px #94a3b866",
                }}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-medium text-slate-500 dark:text-slate-400">
                    {t("notAnswered")}
                  </span>
                  <span className="text-sm font-bold tabular-nums text-slate-500 dark:text-slate-400">
                    {skipped}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const data = (question.breakdown || []).filter((d) => Number(d.count) > 0);

  /* Se añade «Sin responder» al desglose siempre que haya saltado contestado,
     de modo que aparezca como una más en el chart y no como texto aparte. */
  if (skipped > 0) {
    data.push({ label: t("notAnswered"), count: skipped, isSkipped: true });
  }

  if (!data.length) return <Empty />;

  /* ── Clasificación por escala: cada opción muestra el número de la escala
     que eligieron las personas (promedio) junto a cuántas la puntuaron. ── */
  if (question.type === "importancia") {
    return <ImportanciaBreakdown question={question} skipped={skipped} />;
  }

  /* ── Matriz Likert: cada fila (afirmación) con su media y la distribución
     por columna de la escala, apilada en una sola barra. ── */
  if (question.type === "likert_matrix") {
    return <LikertBreakdown question={question} skipped={skipped} />;
  }

  /* ── Todo el desglose numérico, con el diseño del embudo de conversión ── */
  const localizeBreakdownLabel = (d) => {
    // El backend emite «Yes»/«No» canónicos; en pantalla se localiza igual que
    // en el documento exportado (`t("yes")` / `t("no")`).
    if (question.type === "yes_no") {
      if (d.label === "Yes") return t("yes");
      if (d.label === "No") return t("no");
    }
    return d.label;
  };
  return (
    <div>
      <PrismBars
        data={data.map((d) => ({
          label: localizeBreakdownLabel(d),
          value: d.count,
          muted: d.isSkipped === true,
        }))}
        palette={PRIMORDIAL_PALETTE}
      />
    </div>
  );
}

/* ── Clasificación por escala ──────────────────────────────────────────────
   Cada opción es una fila de vidrio con: el nombre de la opción, el número
   medio de la escala que le asignaron las personas (p. ej. «2.8 / 8») y
   cuántas la puntuaron. El tubo crece con el promedio sobre el máximo de
   la escala (score/max, la misma fracción de la píldora), de modo que
   "más alto" = prioridad media mayor y una puntuación mínima se pinta
   (1/8 no es una fila vacía: hubo respuesta).
   El número y el conteo llevan un Tooltip moderno que explica qué significa
   cada cifra (promedio, máximo de la escala, personas que puntuaron) y el
   rango total de la escala. */
function ImportanciaBreakdown({ question, skipped = 0 }) {
  const { t } = useLanguage();
  const { isDark } = useTheme();
  const rows = (question.breakdown || []).filter((d) => Number(d.count) > 0);
  const scale = question.scale || null;
  const min = Number(scale?.min) || 1;
  const max = Number(scale?.max) || 5;

  /* «Sin responder» entra como una fila más del desglose (personas que no
     puntuaron ninguna opción), sin puntuación media ni barra de progreso,
     para que aparezca dentro del mismo diseño que el resto de opciones. */
  const items = [...rows];
  if (skipped > 0) {
    items.push({ label: t("notAnswered"), count: skipped, isSkipped: true });
  }

  if (!items.length) return <Empty />;

  return (
    <div className={`pb-list fn-list qb-list ${isDark ? "pb-dark fn-dark" : "pb-light fn-light"}`}>
        {items.map((d, i) => {
          const isSkipped = d.isSkipped;
          const pal = isSkipped ? MUTED_PAL : PRIMORDIAL_PAL;
          const score = isSkipped
            ? null
            : d.averageScore != null
            ? Number(d.averageScore)
            : null;
          /* El tubo mide score/max —la misma fracción que enseña la píldora
             «6.4 / 8»—, NO (score−min)/(max−min): con la resta de recorrido,
             una puntuación mínima (1/8, la respuesta única típica) medía
             0 % y la fila se veía vacía pese a estar contestada. Mínimo
             visible del 4 % para cualquier media > 0, como el mínimo
             visual del embudo: la píldora lleva el número exacto. */
          const pct =
            score != null
              ? Math.min(100, Math.max(((score / max) * 100) || 0, score > 0 ? 4 : 0))
              : 0;
          return (
            <div
              key={isSkipped ? "__skipped__" : d.label}
              className="fn-row qb-row2"
              style={{ "--fl": pal.light, "--fb": pal.base, "--fd": pal.deep }}
              {...cursorPointerProps}
            >
              <div className="qb-top">
                <span className="fn-icon qb-chip" aria-hidden="true">
                  <span
                    className="qb-chip-dot"
                    style={{
                      background: `linear-gradient(135deg, ${pal.light}, ${pal.base})`,
                      boxShadow: `0 0 10px ${pal.base}99`,
                    }}
                  />
                </span>
                    <span className="pb-name qb-top-name" title={d.label}>
                      {d.label}
                    </span>
                    {!isSkipped && score != null && (
                      <Tooltip
                        side="top"
                        align="end"
                        maxWidth={240}
                        className="shrink-0"
                        content={
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wider opacity-60">
                              {t("scaleInfoTitle")}
                            </p>
                            <div className="space-y-1 text-xs leading-snug">
                              <div className="flex gap-2">
                                <span className="w-8 shrink-0 text-right font-bold tabular-nums">
                                  {score}
                                </span>
                                <span className="opacity-90">{t("scaleInfoAvg")}</span>
                              </div>
                              <div className="flex gap-2">
                                <span className="w-8 shrink-0 text-right font-bold tabular-nums">
                                  / {max}
                                </span>
                                <span className="opacity-90">{t("scaleInfoMax")}</span>
                              </div>
                              <div className="flex gap-2">
                                <span className="w-8 shrink-0 text-right font-bold tabular-nums">
                                  {d.count}
                                </span>
                                <span className="opacity-90">{t("scaleInfoCount")}</span>
                              </div>
                            </div>
                            <p className="border-t border-slate-200/70 pt-1 text-[10px] opacity-60 dark:border-slate-600/50">
                              {t("scaleInfoRange")}: {min}–{max}
                            </p>
                          </div>
                        }
                      >
                        <span className="pb-pill fn-pill cursor-help">
                          {score} / {max}
                        </span>
                      </Tooltip>
                    )}
                <Tooltip
                  side="top"
                  align="end"
                  maxWidth={200}
                  className="shrink-0"
                  content={
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold leading-none tabular-nums">{d.count}</p>
                      <p className="text-xs leading-snug">{t("scaleInfoCount")}</p>
                    </div>
                  }
                >
                  <span className="pb-count cursor-help">{d.count}</span>
                </Tooltip>
              </div>
              <FluidTube pct={pct} index={i} />
            </div>
          );
        })}
    </div>
  );
}

/* ── Matriz Likert ─────────────────────────────────────────────────────────
   Cada fila es una afirmación: su puntuación media sobre el máximo de la
   escala, cuántas personas la valoraron y la barra apilada con el reparto
   por columna (mismo color por columna en todas las filas y en la leyenda). */
function LikertBreakdown({ question, skipped = 0 }) {
  const { t } = useLanguage();
  const { isDark } = useTheme();
  const rows = (question.breakdown || []).filter((d) => Number(d.count) > 0);
  const columns = question.columns || [];
  const maxValue = columns.length ? Number(columns[columns.length - 1].value) || 5 : 5;
  const minValue = columns.length ? Number(columns[0].value) || 1 : 1;

  const items = [...rows];
  if (skipped > 0) {
    items.push({ label: t("notAnswered"), count: skipped, isSkipped: true });
  }
  if (!items.length) return <Empty />;

  return (
    <div>
      <div className={`pb-list fn-list qb-list ${isDark ? "pb-dark fn-dark" : "pb-light fn-light"}`}>
        {items.map((d, i) => {
          const isSkipped = d.isSkipped;
          const pal = isSkipped ? MUTED_PAL : PRIMORDIAL_PAL;
          const score = !isSkipped && d.averageScore != null ? Number(d.averageScore) : null;
          const distribution = Array.isArray(d.distribution) ? d.distribution : [];
          const segments = distribution.map((seg) => ({
            pct: d.count > 0 ? (Number(seg.count) / d.count) * 100 : 0,
            pal: PRIMORDIAL_PAL,
          }));
          return (
            <div
              key={isSkipped ? "__skipped__" : d.label}
              className="fn-row qb-row2"
              style={{ "--fl": pal.light, "--fb": pal.base, "--fd": pal.deep }}
              {...cursorPointerProps}
            >
              <div className="qb-top">
                <span className="fn-icon qb-chip" aria-hidden="true">
                  <span
                    className="qb-chip-dot"
                    style={{
                      background: `linear-gradient(135deg, ${pal.light}, ${pal.base})`,
                      boxShadow: `0 0 10px ${pal.base}99`,
                    }}
                  />
                </span>
                <span className="pb-name qb-top-name" title={d.label}>
                  {d.label}
                </span>
                {!isSkipped && score != null && (
                  <Tooltip
                    side="top"
                    align="end"
                    maxWidth={240}
                    className="shrink-0"
                    content={
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider opacity-60">
                          {t("scaleInfoTitle")}
                        </p>
                        <div className="space-y-1 text-xs leading-snug">
                          <div className="flex gap-2">
                            <span className="w-8 shrink-0 text-right font-bold tabular-nums">
                              {score}
                            </span>
                            <span className="opacity-90">{t("likertInfoAvg")}</span>
                          </div>
                          <div className="flex gap-2">
                            <span className="w-8 shrink-0 text-right font-bold tabular-nums">
                              / {maxValue}
                            </span>
                            <span className="opacity-90">{t("scaleInfoMax")}</span>
                          </div>
                          <div className="flex gap-2">
                            <span className="w-8 shrink-0 text-right font-bold tabular-nums">
                              {d.count}
                            </span>
                            <span className="opacity-90">{t("likertInfoCount")}</span>
                          </div>
                        </div>
                        <p className="border-t border-slate-200/70 pt-1 text-[10px] opacity-60 dark:border-slate-600/50">
                          {t("scaleInfoRange")}: {minValue}–{maxValue}
                        </p>
                      </div>
                    }
                  >
                    <span className="pb-pill fn-pill cursor-help">
                      {score} / {maxValue}
                    </span>
                  </Tooltip>
                )}
                <Tooltip
                  side="top"
                  align="end"
                  maxWidth={200}
                  className="shrink-0"
                  content={
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold leading-none tabular-nums">{d.count}</p>
                      <p className="text-xs leading-snug">{t("likertInfoCount")}</p>
                    </div>
                  }
                >
                  <span className="pb-count cursor-help">{d.count}</span>
                </Tooltip>
              </div>
              <FluidTube segments={segments} index={i} />
            </div>
          );
        })}
      </div>
      {columns.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
          {columns.map((column) => {
            const segPal = PRIMORDIAL_PAL;
            return (
              <span key={column.value} className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: `linear-gradient(135deg, ${segPal.light}, ${segPal.base})` }}
                />
                {column.label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Empty() {
  const { t } = useLanguage();
  return (
    <div className="py-8 text-center">
      <p className="text-sm font-medium text-slate-400 dark:text-slate-500">{t("noDataYet")}</p>
    </div>
  );
}
