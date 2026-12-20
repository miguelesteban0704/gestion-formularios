import { Monitor, Moon, Sun } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "../../hooks/useTheme.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { cn } from "../../lib/utils.js";
import "./ThemeToggle.css";

const MODE_ICONS = { system: Monitor, dark: Moon, light: Sun };
const MODE_LABEL_KEYS = { system: "systemMode", dark: "darkMode", light: "lightMode" };
const MODES = ["system", "dark", "light"];

/**
 * Botón de cambio de tema con 3 estados: Sistema → Oscuro → Claro → Sistema.
 *
 * - Sistema: icono de monitor (sincronizado con el sistema operativo).
 * - Oscuro : icono de luna.
 * - Claro  : icono de sol.
 *
 * La preferencia se persiste en localStorage (formly_theme_v2) en cada cambio manual
 * y, en modo "system", se escuchan los cambios del SO vía matchMedia.
 *
 * Diseño "Celestial Track": interruptor de 3 posiciones con un paisaje vivo
 * (día con sol y nubes, noche con luna y estrellas, sistema mitad y mitad). Los
 * estilos viven en ThemeToggle.css. La API (props) no cambió.
 */
export function ThemeToggle({
  showLabel = false,
  className,
  iconWrapClassName,
  iconClassName = "h-4 w-4",
  labelClassName,
}) {
  const { theme, toggle } = useTheme();
  const { t } = useLanguage();

  const mode = MODES.includes(theme) ? theme : "system";
  const Icon = MODE_ICONS[mode];
  const label = t(MODE_LABEL_KEYS[mode]);

  return (
    <button
      type="button"
      onClick={(e) => {
        // El revelado circular nace en la ficha (sol/luna) del interruptor.
        const el = e.currentTarget.querySelector(".tt-thumb") || e.currentTarget;
        const r = el.getBoundingClientRect();
        toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
      className={cn("tt-btn", showLabel && "tt-btn--label", className)}
      data-mode={mode}
      aria-label={t("toggleTheme")}
      title={`${t("toggleTheme")} · ${label}`}
    >
      {/* Pista: un paisaje que cambia entre día, noche y «sistema» (mitad y mitad) */}
      <span className="tt-track" aria-hidden="true">
        <span className="tt-sky tt-sky--sys" />
        <span className="tt-sky tt-sky--night">
          <i className="tt-star" style={{ left: "14%", top: "24%", "--d": "0s" }} />
          <i className="tt-star" style={{ left: "30%", top: "62%", "--d": ".6s" }} />
          <i className="tt-star tt-star--lg" style={{ left: "46%", top: "28%", "--d": "1.1s" }} />
          <i className="tt-star" style={{ left: "58%", top: "70%", "--d": ".3s" }} />
          <i className="tt-star" style={{ left: "20%", top: "78%", "--d": "1.6s" }} />
        </span>
        <span className="tt-sky tt-sky--day">
          <i className="tt-cloud" style={{ right: "10%", bottom: "-6%", "--w": "1.5rem" }} />
          <i className="tt-cloud" style={{ right: "34%", bottom: "-22%", "--w": "1.1rem", opacity: 0.7 }} />
        </span>
        <span className="tt-thumb">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={mode}
              initial={{ rotate: -120, opacity: 0, scale: 0.3 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 120, opacity: 0, scale: 0.3 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className={cn("grid place-items-center", iconWrapClassName)}
            >
              <Icon className={iconClassName} strokeWidth={1.9} />
            </motion.span>
          </AnimatePresence>
        </span>
      </span>
      {showLabel && (
        <span className={cn("tt-label", labelClassName)}>
          <b>{label}</b>
          <small className="tt-dots" aria-hidden="true">
            {MODES.map((m) => (
              <i key={m} className={m === mode ? "is-on" : undefined} />
            ))}
          </small>
        </span>
      )}
      {/* Anuncia el modo actual a lectores de pantalla al cambiar */}
      <span className="tt-sr" role="status" aria-live="polite">
        {label}
      </span>
    </button>
  );
}
