import { useNavigate } from "react-router-dom";
import { FolderOpen, Plus, Sparkles, BarChart3, Check } from "lucide-react";
import { Button } from "../components/ui/Button.jsx";
import { FormsBrowser } from "../components/forms/FormsBrowser.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { builderPath } from "../lib/routes.js";

export default function MyForms() {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { user } = useAuth();
  return (
    <div className="animate-page-enter mx-auto max-w-7xl px-4 py-8 lg:px-8">
      <header className="mf-hero">
        {/* Aurora: tres focos de luz que derivan despacio (solo transform, va en la GPU). */}
        <span className="mf-blob mf-blob--a" aria-hidden="true" />
        <span className="mf-blob mf-blob--b" aria-hidden="true" />
        <span className="mf-blob mf-blob--c" aria-hidden="true" />

        <div className="mf-hero-copy">
          <span className="mf-eyebrow">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
            {t("yourForms")}
          </span>
          <h1 className="mf-title">{t("myForms")}</h1>
          <p className="mf-sub">{t("allFormsDescription")}</p>
          <Button className="mf-cta" onClick={() => navigate(builderPath(language, "new", {}, user?.entity?.code))}>
            <Plus className="mf-cta-ico h-4 w-4" strokeWidth={2.6} /> {t("newForm")}
          </Button>
        </div>

        {/* Mazo de formularios flotantes: pura decoración (CSS), oculta en móvil. */}
        <div className="mf-deck" aria-hidden="true">
          <div className="mf-fc mf-fc--back">
            <i className="mf-fc-bar" />
            <i className="mf-fc-line" />
            <i className="mf-fc-line mf-fc-line--s" />
          </div>
          <div className="mf-fc mf-fc--mid">
            <i className="mf-fc-bar" />
            <span className="mf-fc-row"><b /><i className="mf-fc-line" /></span>
            <span className="mf-fc-row"><b /><i className="mf-fc-line mf-fc-line--s" /></span>
            <i className="mf-fc-btn" />
          </div>
          <div className="mf-fc mf-fc--front">
            <span className="mf-fc-head">
              <em><FolderOpen className="h-3.5 w-3.5" strokeWidth={2.2} /></em>
              <i className="mf-fc-line" />
            </span>
            <i className="mf-fc-input" />
            <i className="mf-fc-input mf-fc-input--s" />
            <span className="mf-fc-chart"><u /><u /><u /><u /><u /></span>
            <span className="mf-fc-ok"><Check className="h-3 w-3" strokeWidth={3} /></span>
          </div>
          <span className="mf-fc-stat"><BarChart3 className="h-3.5 w-3.5" strokeWidth={2.2} /><i /></span>
        </div>
      </header>

      <div className="mt-7">
        <FormsBrowser title="" />
      </div>
    </div>
  );
}
