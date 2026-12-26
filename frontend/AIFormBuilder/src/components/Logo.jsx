import { cn } from "../lib/utils.js";
import { useTheme } from "../hooks/useTheme.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";

export function Logo({ className, showText = true, size = 32, tone = "auto" }) {
  const { isDark } = useTheme();
  const { t } = useLanguage();
  // tone="light" / tone="dark": texto blanco (superficie oscura). auto: sigue el tema.
  // El isotipo mantiene SIEMPRE sus colores originales (A negra + punto rojo) con
  // una sombra blanca suave para resaltar en cualquier fondo (claro u oscuro).
  const lightText = tone === "light" || tone === "dark" || (tone === "auto" && isDark);

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img
        src="/favicon.png"
        alt={t("appName")}
        className={cn("logo-mark h-auto w-auto object-contain", showText ? "rounded-none" : "rounded-xl")}
        style={{ width: size, height: size }}
      />
      {showText && <span className={cn("text-lg font-bold tracking-tight", lightText ? "text-white" : "text-fg")}>{t("appName")}</span>}
    </div>
  );
}
