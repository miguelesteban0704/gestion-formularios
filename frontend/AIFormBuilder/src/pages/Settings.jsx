import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  User,
  Palette,
  Check,
  Laptop,
  Monitor,
  Moon,
  Sun,
  ShieldCheck,
  Languages,
  Pipette,
  Settings as SettingsIcon,
} from "lucide-react";

import { settingsApi } from "../services/index.js";
import { useTheme } from "../hooks/useTheme.js";
import { useAuth } from "../hooks/useAuth.js";
import { useLanguage, DEFAULT_LANGUAGE } from "../contexts/LanguageContext.jsx";
import { DEFAULT_ACCENT } from "../lib/accent.js";
import { setAppearanceExplicitSave } from "../components/settings/appearanceSaveGate.js";
import { useUpdateAppearance } from "../hooks/useSettings.js";
import SessionsPanel from "../components/settings/SessionsPanel.jsx";
import UserProfileSettings from "../components/settings/UserProfileSettings.jsx";
import { Button } from "../components/ui/Button.jsx";
import { AccentPicker } from "../components/settings/AccentPicker.jsx";
import { cn } from "../lib/utils.js";
import "./settings.css";

/* Configuración · SuperAdmin · «Consola de mando». Héroe con aurora y órbita,
   navegación con indicador deslizante (teclado: flechas, Inicio, Fin), tarjetas
   de cristal y un dock de guardado que dice QUÉ cambió. La lógica de guardado
   explícito (tema + acento + idioma) es la misma de siempre; ⌘/Ctrl+S es un
   atajo al mismo botón. Estilos en `settings.css` (prefijo `st-`). */

export default function Settings() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [tab, setTab] = useState("appearance");
  const tabRefs = useRef({});

  const TABS = [
    { id: "perfil", icon: User, label: t("tabProfile"), desc: t("settingsTabPerfilDesc") },
    { id: "appearance", icon: Palette, label: t("tabAppearance"), desc: t("settingsTabAppearanceDesc") },
    { id: "devices", icon: Laptop, label: t("tabDevices"), desc: t("settingsTabDevicesDesc") },
  ];

  /* Identidad: los campos exactos dependen de la sesión; se cae con elegancia. */
  const nombre = user?.name || user?.fullName || user?.displayName || "";
  const correo = user?.email || "";
  const base = nombre || correo || "SA";
  const iniciales =
    base
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0])
      .join("")
      .toUpperCase() || "SA";

  const onKeyDown = (orientation) => (e) => {
    const i = TABS.findIndex((x) => x.id === tab);
    let n = i;
    if (e.key === "Home") n = 0;
    else if (e.key === "End") n = TABS.length - 1;
    else if (e.key === "ArrowDown" || e.key === "ArrowRight") n = (i + 1) % TABS.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = (i - 1 + TABS.length) % TABS.length;
    else return;
    e.preventDefault();
    setTab(TABS[n].id);
    requestAnimationFrame(() => tabRefs.current[`${orientation}-${TABS[n].id}`]?.focus());
  };

  /* Misma lista para móvil (píldoras) y escritorio (lateral): cambia solo la
     orientación. El indicador se desliza entre pestañas (`layoutId`). */
  const renderTabs = (orientation) => (
    <nav
      className={orientation === "v" ? "st-nav-v" : "st-nav-h"}
      role="tablist"
      aria-orientation={orientation === "v" ? "vertical" : "horizontal"}
      aria-label={t("settingsSections")}
      onKeyDown={onKeyDown(orientation)}
    >
      {TABS.map(({ id, icon: Icon, label, desc }) => {
        const active = tab === id;
        return (
          <button
            key={id}
            ref={(el) => {
              tabRefs.current[`${orientation}-${id}`] = el;
            }}
            type="button"
            role="tab"
            id={`st-tab-${orientation}-${id}`}
            aria-selected={active}
            aria-controls="st-panel"
            tabIndex={active ? 0 : -1}
            onClick={() => setTab(id)}
            className="st-tab"
          >
            {active && (
              <motion.span
                layoutId={`st-ind-${orientation}`}
                className="st-tab-ind"
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36 }}
                aria-hidden="true"
              />
            )}
            <span className="st-tab-ico" aria-hidden="true">
              <Icon />
            </span>
            <span className="st-tab-txt">
              <span className="st-tab-label">{label}</span>
              <span className="st-tab-desc">{desc}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );

  const actual = TABS.find((x) => x.id === tab);

  return (
    <div className="st-root animate-page-enter mx-auto max-w-6xl px-4 py-8 pb-24 lg:px-8">
      <header className="st-hero">
        <div className="st-hero-bg" aria-hidden="true">
          <div className="st-hero-aura" />
          <div className="st-hero-dots" />
          <div className="st-hero-grain" />
        </div>

        <div className="st-hero-copy">
          <span className="st-role">
            <ShieldCheck aria-hidden="true" />
            {t("settingsSuperAdminRole")}
            <i className="st-role-dot" aria-hidden="true" />
          </span>
          <h1 className="st-h1">
            <span className="inline-grid h-10 w-10 place-items-center rounded-2xl border border-brand-200/60 bg-gradient-to-br from-brand-50 to-brand-100/50 text-brand-700 shadow-sm dark:border-brand-800/30 dark:from-brand-950/40 dark:to-brand-900/30 dark:text-white mr-2 align-middle">
              <SettingsIcon className="h-5 w-5" />
            </span>
            {t("settings")}
          </h1>
          <p className="st-lead">{t("settingsSubtitle")}</p>
          {(nombre || correo) && (
            <p className="st-ident">
              {nombre && <b>{nombre}</b>}
              {nombre && correo && " · "}
              {correo}
            </p>
          )}
        </div>

        <div className="st-orbit" aria-hidden="true">
          <i />
          <i />
          <i />
          <span className="st-avatar">{iniciales}</span>
        </div>
      </header>

      <div className="st-layout">
        {renderTabs("v")}
        {renderTabs("h")}

        <div className="st-content">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              id="st-panel"
              role="tabpanel"
              aria-label={actual?.label}
              initial={{ opacity: 0, y: reduce ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduce ? 0 : -8 }}
              transition={{ duration: reduce ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5"
            >
              {tab === "perfil" && <UserProfileSettings />}
              {tab === "appearance" && <AppearanceSettings />}
              {tab === "devices" && <SessionsPanel />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────── Apariencia ─────────────────────────────────── */

function AppearanceSettings() {
  const { t } = useLanguage();
  const { theme, setTheme, accent, setAccent } = useTheme();
  const { language, changeLanguage } = useLanguage();
  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: settingsApi.get });

  // Guardado explícito: mientras esta pestaña está abierta, PreferencesSync no
  // autoguarda. Solo el botón "Guardar cambios" persiste tema+acento+idioma.
  useEffect(() => {
    setAppearanceExplicitSave(true);
    return () => setAppearanceExplicitSave(false);
  }, []);

  const saved = settings
    ? {
        theme: settings.theme,
        accentColor: settings.accentColor,
        language: settings.language,
      }
    : null;

  // ¿Qué difiere de lo que el backend tiene en la cuenta? (por campo, para el dock)
  const themeDiff = Boolean(saved) && theme !== saved.theme;
  const accentDiff = Boolean(saved) && (accent || "").toLowerCase() !== (saved.accentColor || "").toLowerCase();
  const langDiff = Boolean(saved) && language !== saved.language;
  const dirty = themeDiff || accentDiff || langDiff;
  const cambios = [
    themeDiff && t("themeSection"),
    langDiff && t("languageSection"),
    accentDiff && t("accentSection"),
  ].filter(Boolean);

  // Un único camino de guardado: el hook emite UN toast que nace en carga y se
  // actualiza en el mismo sitio (tracked). Sin spinner duplicado en el botón.
  const persisted = useUpdateAppearance();
  const guardar = () => persisted.mutate({ theme, accentColor: accent, language });

  const discard = () => {
    if (!saved) return;
    setTheme(saved.theme || "system");
    setAccent(saved.accentColor || DEFAULT_ACCENT);
    changeLanguage(saved.language || DEFAULT_LANGUAGE);
  };

  // ⌘/Ctrl+S = botón «Guardar» (solo si hay cambios y no hay un guardado en curso).
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (dirty && !persisted.isPending) guardar();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, persisted.isPending, theme, accent, language]);

  const atajo =
    typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || "")
      ? "⌘S"
      : "Ctrl S";

  // Los pickers actualizan el contexto (vista previa en vivo) pero NO persisten.
  const pickTheme = setTheme;
  const pickAccent = setAccent;
  const pickLanguage = changeLanguage;

  return (
    <>
      <Section icon={Palette} title={t("appearance")} desc={t("appearanceDescription")}>
        <SubSection icon={Sun} title={t("themeSection")}>
          <div className="st-grid-3">
            <ThemeOption active={theme === "system"} onClick={() => pickTheme("system")} icon={Monitor} label={t("system")} mode="system" />
            <ThemeOption active={theme === "dark"} onClick={() => pickTheme("dark")} icon={Moon} label={t("dark")} mode="dark" />
            <ThemeOption active={theme === "light"} onClick={() => pickTheme("light")} icon={Sun} label={t("light")} mode="light" />
          </div>
        </SubSection>

        <SubSection icon={Languages} title={t("languageSection")} desc={t("languageDesc")}>
          <div className="st-grid-2">
            <LanguageOption active={language === "es"} onClick={() => pickLanguage("es")} code="es" label="Español" />
            <LanguageOption active={language === "en"} onClick={() => pickLanguage("en")} code="en" label="English" />
          </div>
        </SubSection>

        <SubSection icon={Pipette} title={t("accentSection")} desc={t("accentDesc")}>
          <AccentPicker
            value={accent}
            onChange={pickAccent}
            resetLabel={t("resetAccent")}
            customLabel={t("accentCustom")}
            customDesc={t("accentCustomDesc")}
            invalidHex={t("accentInvalidHex")}
            previewLabel={t("accentPreview")}
            previewButton={t("accentPreviewButton")}
            previewChip={t("accentPreviewChip")}
            previewTooltip={t("accentPreviewTooltip")}
          />
        </SubSection>
      </Section>

      {/* Dock de guardado: siempre a mano, y dice qué cambió. */}
      <div className="st-dock-wrap">
        <div className="st-dock" data-dirty={dirty}>
          <div className="st-dock-info">
            <span className="st-led" aria-hidden="true" />
            <div className="min-w-0">
              <p className="st-dock-title" aria-live="polite">
                {dirty ? t("unsavedChanges") : t("appearanceUpToDate")}
              </p>
              {dirty && cambios.length > 0 ? (
                <ul className="st-chips" aria-label={t("settingsPendingChangesAria")}>
                  {cambios.map((c) => (
                    <li key={c} className="st-chip">
                      {c}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="st-dock-hint">{t("appearanceSaveHint")}</p>
              )}
            </div>
          </div>
          <div className="st-dock-actions">
            <Button variant="ghost" size="sm" onClick={discard} disabled={!dirty || persisted.isPending}>
              {t("discardChanges")}
            </Button>
            <Button size="sm" loading={persisted.isPending} disabled={!dirty} onClick={guardar}>
              {t("saveAppearance")}
              <kbd className="st-kbd" aria-hidden="true">
                {atajo}
              </kbd>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

/* ─────────────────────────── Helpers de UI ─────────────────────────────── */

/* Tarjeta de cristal: el foco de luz sigue al puntero (solo con hover real). */
function Section({ icon: Icon, title, desc, action, children }) {
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <section className="st-card" onPointerMove={onMove}>
      <span className="st-card-grain" aria-hidden="true" />
      <div className="st-card-head">
        <div className="flex min-w-0 items-center gap-3">
          <span className="st-medal" aria-hidden="true">
            <Icon />
          </span>
          <div className="min-w-0">
            <h3 className="st-card-title truncate">{title}</h3>
            {desc && <p className="st-card-desc">{desc}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function SubSection({ icon: Icon, title, desc, children }) {
  return (
    <div className="st-sub">
      <div className="st-sub-head">
        <span className="st-sub-ico" aria-hidden="true">
          <Icon />
        </span>
        <div className="min-w-0">
          <h4 className="st-sub-title">{title}</h4>
          {desc && <p className="st-sub-desc">{desc}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

function ThemeOption({ active, onClick, icon: Icon, label, mode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} data-active={active} className="st-theme">
      <ThemePreview mode={mode} />
      <span className="st-theme-foot">
        <span className="st-theme-ico" aria-hidden="true">
          <Icon />
        </span>
        <span className="st-theme-label truncate">{label}</span>
      </span>
      <span className="st-check" aria-hidden="true">
        <Check strokeWidth={3} />
      </span>
    </button>
  );
}

function LanguageOption({ active, onClick, code, label }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} data-active={active} className="st-lang">
      <span className="st-flag" aria-hidden="true">
        <span className={cn("flag-icon", code === "es" ? "flag-es" : "flag-en")} />
      </span>
      <span className="st-lang-txt">
        <span className="st-lang-name truncate">{label}</span>
        <span className="st-lang-code">{code.toUpperCase()}</span>
      </span>
      <span className="st-check" aria-hidden="true">
        <Check strokeWidth={3} />
      </span>
    </button>
  );
}

/* Miniatura de la app en claro/oscuro; «sistema» las parte en diagonal. El
   acento de las miniaturas es el vivo: cambia al elegir color. */
function PreviewPane({ mode, half }) {
  return (
    <span className={cn("st-prev", half && "st-prev--half")} data-mode={mode}>
      <span className="st-prev-side">
        <i />
        <i />
        <i />
      </span>
      <span className="st-prev-main">
        <span className="st-prev-top">
          <i />
          <i />
        </span>
        <span className="st-prev-card">
          <i />
          <i />
        </span>
        <span className="st-prev-row">
          <i />
          <i />
        </span>
      </span>
    </span>
  );
}

function ThemePreview({ mode }) {
  return (
    <span className="st-prev-wrap" aria-hidden="true">
      {mode === "system" ? (
        <>
          <PreviewPane mode="light" />
          <PreviewPane mode="dark" half />
        </>
      ) : (
        <PreviewPane mode={mode} />
      )}
    </span>
  );
}
