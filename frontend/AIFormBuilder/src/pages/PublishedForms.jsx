import { Navigate } from "react-router-dom";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { isGuest, homePathForRole } from "../lib/roles.js";
import { useRoleT } from "../lib/roleI18n.js";
import { FormsBrowser } from "../components/forms/FormsBrowser.jsx";
import { PageLoader } from "../components/ui/Feedback.jsx";
import { HowItWorksSlider } from "../components/public/HowItWorksSlider.jsx";
import { HomeHeroSection } from "../components/public/HomeHeroSection.jsx";
import { HomeBanner, HomeSteps, HomeFaq, SectionHead, useHomeCopy } from "../components/public/HomeSections.jsx";
import { PublicFooter } from "../components/public/PublicFooter.jsx";

/**
 * Portada pública: SOLO encuestas publicadas (de todas las entidades), con
 * buscador y sin filtros. Sin sesión y sin usuario: nadie se autentica para
 * verla. Responder es público en las públicas y por IDP en las privadas
 * (flujo de `PublicForm`); las respuestas sin identidad salen como anónimo.
 *
 * Cuerpo: slider «cómo funciona» → hero existente → banner → catálogo (`FormsBrowser`, sin cambios) →
 * «cómo funciona» → preguntas frecuentes → pie de página. Las anclas
 * `#publicados`, `#como-funciona` y `#faq` son las que enlaza el pie.
 */
export default function PublishedForms() {
  const { t, language } = useLanguage();
  const rt = useRoleT();
  const copy = useHomeCopy();
  const { user, loading: authLoading, isAuthenticated } = useAuth();

  if (authLoading) return <PageLoader label={t("loadingForm")} />;

  // Con sesión de panel, la raíz es su panel.
  if (isAuthenticated && user && !isGuest(user)) {
    return <Navigate to={homePathForRole(user, language)} replace />;
  }

  return (
    <>
      <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
        {/* Banner de arranque: cómo funciona el proyecto, en 3 diapositivas. */}
        <HowItWorksSlider />

        <HomeHeroSection />

        <HomeBanner />

        {/* Catálogo: el mismo FormsBrowser de siempre, ahora con su cabecera. */}
        <section id="publicados" className="pf-section" aria-labelledby="pf-catalog-title">
          <SectionHead
            eyebrow={copy.catalogEyebrow}
            title={copy.catalogTitle}
            text={copy.catalogText}
            id="pf-catalog-title"
          />
          <FormsBrowser title="" guestMode publishedOnly />
        </section>

        <HomeSteps />
        <HomeFaq />
      </div>

      <PublicFooter />
    </>
  );
}
