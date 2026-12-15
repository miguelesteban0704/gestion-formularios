const T0 = performance.now();
if (new URLSearchParams(location.search).get("theme") === "light") {
  localStorage.setItem("formly_theme_v2", "light");
}
import React from "react";
import { createRoot } from "react-dom/client";
import "/src/index.css";
import { LanguageProvider } from "/src/contexts/LanguageContext.jsx";
import { ThemeProvider } from "/src/contexts/ThemeContext.jsx";
import { QuestionChart } from "/src/components/analytics/QuestionChart.jsx";
import { Funnel } from "/src/components/analytics/Funnel.jsx";
import { KpiCard } from "/src/components/analytics/KpiCard.jsx";
import { ClipboardCheck, Eye, TrendingUp, CheckCircle2, Clock } from "lucide-react";
import PrismTopForms from "/src/components/analytics/PrismTopForms.jsx";
import { MemoryRouter } from "react-router-dom";
import PrismVolumeChart from "/src/components/analytics/PrismVolumeChart.jsx";
import PrismGauge from "/src/components/analytics/PrismGauge.jsx";
import PrismColumnBars from "/src/components/analytics/PrismColumnBars.jsx";
import PrismDonut from "/src/components/analytics/PrismDonut.jsx";
import { ChartCard } from "/src/components/analytics/ChartCard.jsx";

const cols = [
  { value: 1, label: "Muy en desacuerdo" },
  { value: 2, label: "En desacuerdo" },
  { value: 3, label: "Neutral" },
  { value: 4, label: "De acuerdo" },
  { value: 5, label: "Muy de acuerdo" },
];

function dist(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w, i) => ({
    value: i + 1,
    label: cols[i].label,
    count: Math.max(0, Math.round((w / sum) * total)),
  }));
}

const questions = [];
for (let i = 0; i < 12; i++) {
  if (i % 4 === 0) {
    questions.push({
      id: `r${i}`, type: "radio", label: `Pregunta de opción múltiple ${i + 1}`,
      total: 42, average: null, skipped: 3,
      breakdown: [18, 11, 6, 4, 2, 1].map((c, j) => ({ label: `Opción ${j + 1} con nombre razonablemente largo`, count: c })),
    });
  } else if (i % 4 === 1) {
    questions.push({
      id: `imp${i}`, type: "importancia", label: `Clasificación por escala ${i + 1}`,
      total: 30, average: null, skipped: 2, scale: { min: 1, max: 8 },
      breakdown: [
        { label: "Tiempos de respuesta", count: 12, averageScore: 6.4 },
        { label: "Atención personalizada al ciudadano en oficinas", count: 10, averageScore: 3.1 },
        { label: "Canales digitales", count: 8, averageScore: 4.8 },
        { label: "qqqww", count: 1, averageScore: 1 },
        { label: "Probando Otros 10", count: 1, averageScore: 5 },
        { label: "Solicitud de asignación de Círculo Infantil", count: 9, averageScore: 2.2 },
        { label: "Servicio de citas para trámites", count: 11, averageScore: 5.5 },
        { label: "Oferta laboral", count: 7, averageScore: 1 },
      ],
    });
  } else if (i % 4 === 2) {
    questions.push({
      id: `lk${i}`, type: "likert_matrix", label: `Matriz de opciones ${i + 1}`,
      total: 25, average: null, skipped: 1, columns: cols,
      breakdown: [
        { label: "El personal fue amable y profesional", count: 15, averageScore: 4.2, distribution: dist(15, [0, 1, 2, 6, 6]) },
        { label: "El trámite se resolvió en el primer contacto", count: 14, averageScore: 2.9, distribution: dist(14, [3, 4, 4, 2, 1]) },
        { label: "Los tiempos de espera fueron razonables", count: 13, averageScore: 3.4, distribution: dist(13, [1, 3, 5, 3, 1]) },
        { label: "La información recibida fue clara y completa", count: 12, averageScore: 4.0, distribution: dist(12, [0, 2, 3, 4, 3]) },
      ],
    });
  } else {
    questions.push({
      id: `yn${i}`, type: "yes_no", label: `Sí o no ${i + 1}`,
      total: 20, average: null, skipped: 5,
      breakdown: [{ label: "Yes", count: 17 }, { label: "No", count: 3 }],
    });
  }
}

const timeline = Array.from({ length: 30 }, (_, i) => ({
  date: `2026-11-${String(i + 1).padStart(2, "0")}`,
  count: (i * 7) % 9,
}));

const topForms = [
  { id: "t1", title: "Encuesta de satisfacción ciudadana 2026 con nombre muy largo de formulario", responses: 120, views: 400, conversion: 30, slug: "encuesta-1", history: [{ date: "2026-12-08", count: 30, peakHour: 10 }, { date: "2026-12-09", count: 12, peakHour: 11 }, { date: "2026-12-10", count: 44, peakHour: 9 }] },
  { id: "t2", title: "Necesidades ciudadanas", responses: 85, views: 300, conversion: 28, slug: "necesidades", history: [{ date: "2026-12-08", count: 20, peakHour: 8 }] },
  { id: "t3", title: "Registro de participantes", responses: 60, views: 500, conversion: 12, slug: "registro", history: [] },
  { id: "t4", title: "Formulario de feedback", responses: 41, views: 150, conversion: 27, slug: "feedback", history: [{ date: "2026-12-07", count: 9, peakHour: 15 }, { date: "2026-12-08", count: 11, peakHour: 16 }] },
  { id: "t5", title: "Newsletter semanal", responses: 12, views: 200, conversion: 6, slug: "newsletter", history: [{ date: "2026-12-06", count: 2, peakHour: 12 }] },
];

createRoot(document.getElementById("root")).render(
  <MemoryRouter>
  <ThemeProvider>
    <LanguageProvider>
      <div style={{ padding: 24, maxWidth: 1240, margin: "0 auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12, marginBottom: 20 }}>
          <KpiCard icon={ClipboardCheck} label="Respuestas" value={120} accent="brand" spark={timeline} />
          <KpiCard icon={Eye} label="Vistas" value={400} accent="slate" />
          <KpiCard icon={TrendingUp} label="Conversión" value="30%" accent="gold" progress={30} />
          <KpiCard icon={CheckCircle2} label="Finalización" value="75%" accent="green" progress={75} />
          <KpiCard icon={Clock} label="Tiempo" value="2 min" accent="slate" />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 20, marginBottom: 20 }}>
          <ChartCard title="Volumen de respuestas">
            <PrismVolumeChart data={timeline.map((t, i) => ({ day: t.date.slice(5), count: t.count, cumulative: timeline.slice(0, i + 1).reduce((s, x) => s + x.count, 0) }))} />
          </ChartCard>
          <ChartCard title="Tasa de finalización">
            <PrismGauge value={75} label="completado" />
          </ChartCard>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 20, marginBottom: 20 }}>
          <ChartCard title="Dispositivos">
            <PrismDonut data={[{ label: "Chrome", value: 60 }, { label: "Safari", value: 25 }, { label: "Firefox", value: 15 }]} />
          </ChartCard>
          <ChartCard title="Días con más envíos">
            <PrismColumnBars data={[{ day: "lun", count: 12 }, { day: "mar", count: 20 }, { day: "mié", count: 8 }, { day: "jue", count: 15 }, { day: "vie", count: 30 }, { day: "sáb", count: 5 }, { day: "dom", count: 3 }]} />
          </ChartCard>
          <Funnel views={400} responses={120} completionRate={75} />
        </div>
        <div style={{ marginBottom: 20 }}>
          <PrismTopForms data={topForms} total={318} />
        </div>
        <div style={{ display: "grid", gap: 20, gridTemplateColumns: "1fr 1fr" }}>
          {questions.map((q) => (
            <QuestionChart key={q.id} question={q} />
          ))}
        </div>
      </div>
    </LanguageProvider>
  </ThemeProvider>
  </MemoryRouter>,
);

requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => {
  window.__mountedAt = performance.now();
  window.__t0 = T0;
})));

window.__scrollTest = async () => {
  const height = document.documentElement.scrollHeight;
  const frames = [];
  let last = performance.now();
  let raf = 0;
  let stopped = false;
  const loop = (ts) => {
    frames.push(ts - last);
    last = ts;
    if (!stopped) raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  // Bajada por pasos tipo rueda de ratón, con pausas entre tramos.
  for (let y = 0; y < height; y += 500) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 120));
  }
  await new Promise((r) => setTimeout(r, 400));
  stopped = true;
  cancelAnimationFrame(raf);
  const deltas = frames.filter((d) => d > 0 && d < 1000);
  deltas.sort((a, b) => a - b);
  const long = (ms) => deltas.filter((d) => d > ms).length;
  const inf = document.getAnimations().filter((a) => a.effect && a.effect.getTiming().iterations === Infinity).length;
  return {
    height,
    nodes: document.querySelectorAll("*").length,
    fnRows: document.querySelectorAll(".fn-row").length,
    infiniteAnims: inf,
    totalAnims: document.getAnimations().length,
    mountedMs: Math.round((window.__mountedAt || 0) - (window.__t0 || 0)),
    frames: deltas.length,
    long50: long(50),
    long100: long(100),
    max: Math.round(Math.max(...deltas, 0)),
    p95: Math.round(deltas[Math.floor(deltas.length * 0.95)] || 0),
    avg: Math.round(deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length)),
  };
};
