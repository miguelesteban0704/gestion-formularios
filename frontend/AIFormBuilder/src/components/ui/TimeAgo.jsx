import { useMemo } from "react";
import { useLanguage } from "../../contexts/LanguageContext.jsx";

/**
 * Componente de tiempo relativo (ej. "3 hours ago" / "hace 3 horas")
 * integrado al LanguageContext para que respete el idioma activo.
 */
export function TimeAgo({ date }) {
  const { t, language } = useLanguage();

  return useMemo(() => {
    const d = new Date(date);
    const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
    const units = [
      ["year", 31536000, "timeAgoYear"],
      ["month", 2592000, "timeAgoMonth"],
      ["week", 604800, "timeAgoWeek"],
      ["day", 86400, "timeAgoDay"],
      ["hour", 3600, "timeAgoHour"],
      ["minute", 60, "timeAgoMinute"],
    ];

    for (const [, secs, key] of units) {
      const value = Math.floor(seconds / secs);
      if (value >= 1) {
        return `${t("timeAgoAgo")} ${value} ${t(key)}`;
      }
    }
    return t("timeAgoJustNow");
  }, [date, t]);
}

export default TimeAgo;
