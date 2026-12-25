import { ArrowUp, Lock, ShieldCheck } from "lucide-react";
import { Logo } from "../Logo.jsx";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { scrollToId } from "./HomeSections.jsx";

/*
 * Pie de la portada pública · «Obsidiana».
 *
 * Panel siempre oscuro (con el acento de la cuenta como luz) que cierra la
 * página: marca, descripción, enlaces de la página, enlaces de información,
 * sello de seguridad y barra inferior con copyright y «volver arriba».
 * Estilos en index.css, clases `pf-footer*`; solo tokens `--color-brand-*`.
 *
 * ENLACES: el acceso de los gestores es por puertas `/a/:slug`, no hay un login
 * público genérico, así que NO se enlaza ningún «Acceder». Las columnas de la
 * página usan anclas reales (`#publicados`, `#como-funciona`, `#faq`). Los
 * enlaces de información (privacidad, términos, contacto) se rellenan en `SITE`:
 * solo se pintan los que tengan URL, para no dejar enlaces muertos.
 */

const SITE = {
  // Nombre que acompaña al © (vacío = solo «Todos los derechos reservados»).
  name: "",
  // Rellenar con la URL real (ruta interna, https:// o mailto:). Vacío = no se muestra.
  privacyUrl: "",
  termsUrl: "",
  contactUrl: "",
};

const COPY = {
  es: {
    tagline: "Encuestas y formularios sencillos, seguros y bien diseñados.",
    explore: "Explorar",
    info: "Información",
    pages: [
      { id: "publicados", label: "Encuestas publicadas" },
      { id: "como-funciona", label: "Cómo funciona" },
      { id: "faq", label: "Preguntas frecuentes" },
    ],
    privacy: "Privacidad",
    terms: "Términos de uso",
    contact: "Contacto",
    secure: "Conexión cifrada",
    sessions: "Acceso protegido · sesiones con expiración",
    rights: "Todos los derechos reservados.",
    top: "Volver arriba",
    nav: "Enlaces del sitio",
  },
  en: {
    tagline: "Simple, secure and well-designed surveys and forms.",
    explore: "Explore",
    info: "Information",
    pages: [
      { id: "publicados", label: "Published surveys" },
      { id: "como-funciona", label: "How it works" },
      { id: "faq", label: "FAQ" },
    ],
    privacy: "Privacy",
    terms: "Terms of use",
    contact: "Contact",
    secure: "Encrypted connection",
    sessions: "Protected access · expiring sessions",
    rights: "All rights reserved.",
    top: "Back to top",
    nav: "Site links",
  },
};

export function PublicFooter() {
  const { language } = useLanguage();
  const copy = COPY[language === "es" ? "es" : "en"];
  const year = new Date().getFullYear();

  const infoLinks = [
    { key: "privacy", label: copy.privacy, href: SITE.privacyUrl },
    { key: "terms", label: copy.terms, href: SITE.termsUrl },
    { key: "contact", label: copy.contact, href: SITE.contactUrl },
  ].filter((link) => link.href);

  const goTop = () => {
    let behavior = "smooth";
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) behavior = "auto";
    } catch {
      /* sin matchMedia */
    }
    window.scrollTo({ top: 0, behavior });
  };

  return (
    <footer className="pf-footer">
      <span className="pf-footer-glow" aria-hidden="true" />
      <span className="pf-footer-rim" aria-hidden="true" />

      <div className="pf-footer-inner">
        <div className="pf-footer-grid">
          <div className="pf-footer-brand">
            <Logo size={34} tone="dark" tint />
            <p className="pf-footer-tagline">{copy.tagline}</p>
            <ul className="pf-footer-seals">
              <li>
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                {copy.secure}
              </li>
              <li>
                <Lock className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                {copy.sessions}
              </li>
            </ul>
          </div>

          <nav className="pf-footer-col" aria-label={`${copy.nav}: ${copy.explore}`}>
            <h2 className="pf-footer-title">{copy.explore}</h2>
            <ul>
              {copy.pages.map(({ id, label }) => (
                <li key={id}>
                  <a href={`#${id}`} className="pf-footer-link" onClick={(event) => scrollToId(event, id)}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {infoLinks.length > 0 && (
            <nav className="pf-footer-col" aria-label={`${copy.nav}: ${copy.info}`}>
              <h2 className="pf-footer-title">{copy.info}</h2>
              <ul>
                {infoLinks.map(({ key, label, href }) => (
                  <li key={key}>
                    <a href={href} className="pf-footer-link">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>

        <div className="pf-footer-bar">
          <p>
            © {year}
            {SITE.name ? ` ${SITE.name}.` : "."} {copy.rights}
          </p>
          <button type="button" className="pf-footer-top" onClick={goTop}>
            {copy.top}
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}

export default PublicFooter;
