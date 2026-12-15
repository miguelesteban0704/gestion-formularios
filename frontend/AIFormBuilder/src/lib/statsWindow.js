/**
 * Utilidades de paridad de estadísticas (pantalla ↔ documento).
 *
 * `responsesDeltaNatural`: el KPI «Respuestas» comparaba los últimos 7
 * días CON actividad contra los 7 anteriores CON actividad, así que un
 * formulario cuyas respuestas son de noviembre parecía crecer en diciembre.
 * Aquí las ventanas son naturales (7 días corridos) ancladas en el último
 * día con respuestas de la serie: reciente = [max-6, max], anterior =
 * [max-13, max-7]. Sin actividad, delta 0.
 */
export function responsesDeltaNatural(timeline = []) {
  const rows = (timeline || []).filter((r) => r?.date);
  if (!rows.length) return 0;
  const parse = (iso) => {
    const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
    return y && m && d ? Date.UTC(y, m - 1, d) : null;
  };
  const times = rows.map((r) => parse(r.date)).filter((t) => t != null);
  if (!times.length) return 0;
  const max = Math.max(...times);
  const dayMs = 86400000;
  let recent = 0;
  let prev = 0;
  for (const r of rows) {
    const t = parse(r.date);
    if (t == null) continue;
    const diff = Math.round((max - t) / dayMs);
    const count = Number(r.count) || 0;
    if (diff >= 0 && diff <= 6) recent += count;
    else if (diff >= 7 && diff <= 13) prev += count;
  }
  if (!prev) return recent ? 100 : 0;
  return Math.round(((recent - prev) / prev) * 100);
}

/** Estados legados que el backend trata como publicados en todas partes. */
export function isPublishedStatus(status) {
  return status === "published" || status === "visible" || status === "publico";
}

/**
 * Los navegadores llegan del backend como etiquetas canónicas en inglés
 * («Chrome», «Other»…: las emite `response.repo.js` desde el user-agent) y
 * la pantalla las muestra en el idioma activo resueltas contra el
 * LanguageContext (`browser*`): «Other» → «Otro» en español, «Other» en
 * inglés. Este es el ÚNICO mapa pantalla ↔ documento —antes vivía copiado
 * en Insights, EntityStats y la exportación, y la página de estadísticas
 * de un formulario (Analytics) no lo tenía, así que allí «Other» salía
 * crudo—. Un nombre que no esté en el mapa se respeta tal cual.
 */
export function browserDisplayLabel(label, t) {
  if (typeof t !== "function") return label;
  return (
    {
      Chrome: t("browserChrome"),
      Firefox: t("browserFirefox"),
      Safari: t("browserSafari"),
      Edge: t("browserEdge"),
      Opera: t("browserOpera"),
      Vivaldi: t("browserVivaldi"),
      "Samsung Internet": t("browserSamsungInternet"),
      "UC Browser": t("browserUCBrowser"),
      "Yandex Browser": t("browserYandexBrowser"),
      DuckDuckGo: t("browserDuckDuckGo"),
      Other: t("browserOther"),
    }[label] || label
  );
}

/** Aplica `browserDisplayLabel` a un desglose `[{ label, value }]` del backend. */
export function translateDevices(devices = [], t) {
  return (devices || []).map((d) => ({ ...d, label: browserDisplayLabel(d.label, t) }));
}
