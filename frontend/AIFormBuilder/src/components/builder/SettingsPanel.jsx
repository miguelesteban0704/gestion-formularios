import { useState } from "react";
import { toast } from "sonner";
import { Sparkles, Clock, Target, Users, Lightbulb, Check, Lock, Link2, Palette, Brush, MessageSquareText, Search } from "lucide-react";
import { THEME_LIST } from "../../lib/themes.js";
import { FormArtPanel } from "../public/FormArtPanel.jsx";
import { DoorOpenIcon } from "../ui/CategoryBadge.jsx";
import { LogoDropzone } from "./LogoDropzone.jsx";
import { Input, Textarea, Label } from "../ui/Input.jsx";
import { Switch } from "../ui/Switch.jsx";
import { Button } from "../ui/Button.jsx";
import { cn } from "../../lib/utils.js";
import { checkOnAccent } from "../../lib/accent.js";
import { aiApi, formApi } from "../../services/index.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { resolveFormTitle } from "../../lib/formTitle.js";
import {
  linkedSeoDescriptionPatch,
  linkedSeoDescriptionValue,
  linkedSeoTitlePatch,
  linkedSeoTitleValue,
} from "../../lib/formSeoSync.js";

// La misma paleta del sitio (lib/accent.js): el color del formulario se elige
// del mismo sitio que el color de la cuenta.
const COLORS = [
  "#00D2FF", // electric cyan
  "#9D4EDD", // neon violet
  "#FF007F", // fuchsia
  "#39FF14", // lime
  "#00E676", // emerald
  "#FF6B00", // coral
  "#1E293B", // slate
  "#2563EB", // electric blue
  "#D946EF", // magenta
];

/** Miniature theme preview: a light form sliver beside its art pattern. */
function ThemeThumb({ theme, accent }) {
  return (
    <div className="relative grid h-[4.5rem] w-full grid-cols-[1fr_1fr] overflow-hidden bg-white">
      <div className="p-2.5">
        <div className="h-1.5 w-4/5 rounded-full bg-slate-300" />
        <div className="mt-1.5 h-1 w-3/5 rounded-full bg-slate-200" />
        <div className="mt-2 h-2.5 w-full rounded-[3px] border border-slate-200" />
        <div className="mt-1.5 h-2.5 w-8 rounded-[3px]" style={{ background: accent }} />
      </div>
      <FormArtPanel accent={accent} variant={theme.art} cols={2} rows={3} className="h-full w-full" />
    </div>
  );
}

/** Right-rail editor for form-level settings: theme, branding, copy, SEO. */
export function SettingsPanel({ form, onChange, canManageVisibility = false, onVisibilityChange }) {
  // AI feature hidden - retained in code: `runSummary` used to call
  // `aiApi.formSummary(form)` and render an "AI insights" section with purpose,
  // audience, completion time and suggestions. The handler and its state are
  // gone; the component is kept intact for the backend contract.
  const [logoBusy, setLogoBusy] = useState(false);
  const { t, language } = useLanguage();

  const setSettings = (patch) => onChange({ settings: { ...form.settings, ...patch } });
  const titlePlaceholder = resolveFormTitle(form, language, t("untitledForm"));

  // Los tres estados de visibilidad y su ayuda. Mismo tratamiento visual para
  // la opción activa (decisión del diseño, como el `Segmented` del panel).
  const visibilityHints = {
    public: t("visibilityPublicHint"),
    unlisted: t("visibilityLinkOnlyHint"),
    private: t("visibilityPrivateHint"),
  };
  const visibilityButtonClass = (active) => cn("sp-seg-btn", active && "is-active");

  /* El logo NO pasa por `setSettings`: es un archivo y va en su propia
     petición multipart. El backend devuelve el formulario entero ya
     actualizado, así que se propaga con `onChange` tal cual y el resto de
     ajustes que el usuario tenga sin guardar sobreviven intactos (por eso el
     endpoint escribe con `jsonb_set` sobre una sola clave). */
  const handleLogoUpload = async (file) => {
    setLogoBusy(true);
    try {
      const updated = await formApi.uploadLogo(form._id, file);
      onChange(updated);
      toast.success(t("logoUploaded"));
    } catch (err) {
      // El mensaje técnico lo muestra el propio dropzone; aquí solo se avisa
      // de forma efimera para quien no está mirando esa zona.
      toast.error(err?.response?.data?.message || err?.message || "No se pudo subir el logo");
      throw err;
    } finally {
      setLogoBusy(false);
    }
  };

  const handleLogoRemove = async () => {
    setLogoBusy(true);
    try {
      const updated = await formApi.removeLogo(form._id);
      onChange(updated);
      toast.success(t("logoRemoved"));
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "No se pudo quitar el logo");
      throw err;
    } finally {
      setLogoBusy(false);
    }
  };

  return (
    <div className="sp-root">
      {/* Theme */}
      <Section title={t("theme")} icon={Palette}>
        <div className="sp-themes">
          {THEME_LIST.map((theme) => {
            const active = form.theme === theme.id;
            return (
              <button
                key={theme.id}
                onClick={() => onChange({ theme: theme.id })}
                type="button"
                aria-pressed={active}
                className={cn("sp-theme", active && "is-active")}
              >
                <ThemeThumb theme={theme} accent={form.settings.primaryColor} />
                {active && (
                  <span className="sp-theme-check">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                )}
                <p className="sp-theme-name">{t(`theme_${theme.id}`) || theme.label}</p>
              </button>
            );
          })}
        </div>
      </Section>

      {/* Branding */}
      <Section title={t("branding")} icon={Brush}>
        <Label>{t("primaryColor")}</Label>
        <div className="sp-swatches">
          {COLORS.map((c) => {
            const active = form.settings.primaryColor?.toLowerCase() === c;
            return (
              <button
                key={c}
                onClick={() => setSettings({ primaryColor: c })}
                aria-label={c}
                type="button"
                aria-pressed={active}
                className={cn("sp-swatch", active && "is-active")}
                style={{ "--sw": c }}
              >
                {active && <Check className="h-3.5 w-3.5" strokeWidth={3} style={{ color: checkOnAccent(c) }} />}
              </button>
            );
          })}
        </div>
        <label className="sp-custom">
          <span className="sp-custom-dot" style={{ background: form.settings.primaryColor }} />
          <span className="sp-custom-name">{t("customColor")}</span>
          <span className="sp-custom-hex">{form.settings.primaryColor}</span>
          <input
            type="color"
            value={form.settings.primaryColor}
            onChange={(e) => setSettings({ primaryColor: e.target.value })}
            className="sp-custom-input"
          />
        </label>

        {/* ── Logo ────────────────────────────────────────────────────────
            El selector de archivo va primero porque es el caso normal, y la URL
            queda debajo y plegada: sigue haciendo falta para un logo servido
            desde un CDN, pero no es lo que la mayoria de los autores va a usar,
            y un campo de texto desnudo ocupando media fila del panel es ruido
            cuando lo que se quiere es subir un fichero. */}
        <div className="sp-sub">
          <Label>{t("formLogo")}</Label>
          <LogoDropzone
            logoUrl={form.settings.logo}
            uploading={logoBusy}
            onUpload={handleLogoUpload}
            onRemove={handleLogoRemove}
            labels={{
              title: t("uploadLogo"),
              replace: t("replaceLogo"),
              remove: t("removeLogo"),
              uploading: t("uploadingLogo"),
              hint: t("logoHint"),
              broken: t("logoBroken"),
              errorType: t("logoErrorType"),
              errorSize: t("logoErrorSize"),
            }}
          />

          <div className="sp-sub-inner">
            <Label>{t("logoUrl")}</Label>
            <Input
              value={form.settings.logo}
              placeholder="https://…/logo.png"
              onChange={(e) => setSettings({ logo: e.target.value })}
            />
            <p className="sp-hint">
              {t("logoHint")}
            </p>
          </div>
        </div>

        {/* ── Visibilidad ──────────────────────────────────────────────────
            Solo lo ve el CREADOR de formularios (lo pasa el Builder): lo
            privado (unlisted) y lo restringido exigen entidad, y el
            invitado del sitio no tiene una, así que el selector no debe
            aparecerle. El cambio va por `onVisibilityChange` (endpoint dedicado
            y auditado), NO por el autosave. Misma voz que el `Segmented` del
            panel: activa en marca, resto en neutro. */}
        {canManageVisibility && (
          <div className="sp-sub">
            <Label>{t("formVisibility")}</Label>
            <div
              className="sp-seg"
              role="group"
              aria-label={t("formVisibility")}
            >
              <button
                type="button"
                aria-pressed={form.visibility === "public"}
                onClick={() => onVisibilityChange?.("public")}
                className={visibilityButtonClass(form.visibility === "public")}
              >
                <DoorOpenIcon className="h-4 w-4" aria-hidden="true" />
                {t("visibilityPublic")}
              </button>
              <button
                type="button"
                aria-pressed={form.visibility === "unlisted"}
                onClick={() => onVisibilityChange?.("unlisted")}
                className={visibilityButtonClass(form.visibility === "unlisted")}
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                {t("visibilityLinkOnly")}
              </button>
              <button
                type="button"
                aria-pressed={form.visibility === "private"}
                onClick={() => onVisibilityChange?.("private")}
                className={visibilityButtonClass(form.visibility === "private")}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {t("visibilityPrivate")}
              </button>
            </div>
            <p className="sp-hint">
              {visibilityHints[form.visibility] || t("visibilityPublicHint")}
            </p>
          </div>
        )}

        <div className="sp-sub">
          <div className="sp-range-head">
            <Label>{t("borderRadius")}</Label>
            <span className="sp-range-val">{form.settings.borderRadius}px</span>
          </div>
          <input
            type="range"
            min="0"
            max="28"
            value={form.settings.borderRadius}
            onChange={(e) => setSettings({ borderRadius: Number(e.target.value) })}
            className="sp-range"
            style={{ "--sp-pct": `${(Number(form.settings.borderRadius) / 28) * 100}%` }}
          />
        </div>
      </Section>

      {/* Copy */}
      <Section title={t("messages")} icon={MessageSquareText}>
        <Label>{t("submitButtonText")}</Label>
        <Input value={form.settings.submitButtonText} onChange={(e) => setSettings({ submitButtonText: e.target.value })} />
        <div className="sp-sub-inner">
          <Label>{t("thankYouMessage")}</Label>
          <Textarea
            rows={2}
            value={form.settings.thankYouMessage}
            onChange={(e) => setSettings({ thankYouMessage: e.target.value })}
          />
        </div>
        <div className="sp-switch-box">
          <Switch
            checked={form.settings.showProgressBar}
            onChange={(v) => setSettings({ showProgressBar: v })}
            label={t("showProgress")}
          />
        </div>
      </Section>

      {/* SEO — espejo del título y la descripción del formulario: escribir aquí
          actualiza al instante la cabecera y el lienzo (y al revés). */}
      <Section title={t("seo")} icon={Search}>
        <Label>{t("seoTitle")}</Label>
        <Input
          value={linkedSeoTitleValue(form)}
          placeholder={titlePlaceholder}
          onChange={(e) => onChange(linkedSeoTitlePatch(form, e.target.value))}
        />
        <div className="sp-sub-inner">
          <Label>{t("seoDescription")}</Label>
          <Textarea
            rows={2}
            value={linkedSeoDescriptionValue(form)}
            placeholder={t("descriptionOptional")}
            onChange={(e) => onChange(linkedSeoDescriptionPatch(form, e.target.value))}
          />
        </div>
      </Section>

      {/* AI feature hidden - retained in code: the "AI insights" section used to
          render here (Sparkles → runSummary → aiApi.formSummary, showing purpose,
          audience, completion time and suggestions). The handler and its state are
          gone; the component is kept intact for the backend contract. */}
    </div>
  );
}

function Section({ title, icon: Icon, children }) {
  return (
    <section className="sp-section">
      <h3 className="sp-title">
        {Icon && (
          <span className="sp-title-ico" aria-hidden="true">
            <Icon className="h-3.5 w-3.5" strokeWidth={2.2} />
          </span>
        )}
        <span>{title}</span>
        <span className="sp-title-line" aria-hidden="true" />
      </h3>
      <div className="sp-card">{children}</div>
    </section>
  );
}

function Insight({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <div className="flex gap-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
      <div>
        <span className="font-medium text-fg">{label}: </span>
        <span className="text-muted">{value}</span>
      </div>
    </div>
  );
}
