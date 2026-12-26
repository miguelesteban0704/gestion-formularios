import { useEffect, useRef } from "react";
import { ArrowRight, ArrowUp, ArrowUpRight, EyeOff, Globe, Lock, ShieldCheck } from "lucide-react";
import { Logo } from "../Logo.jsx";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { scrollToId } from "./HomeSections.jsx";

/*
 * Pie de la portada pública · «Obsidiana» (v2).
 *
 * Panel siempre oscuro (con el acento de la cuenta como luz) que cierra la
 * página. De arriba abajo:
 *   1. Banda de llamada a la acción con aro de luz giratorio.
 *   2. Rejilla: marca + sellos de seguridad, enlaces de la página, modalidades
 *      de participación y (solo si están configurados) enlaces de información.
 *   3. Marquesina de palabras clave.
 *   4. Wordmark gigante, recortado por abajo: solo contorno, y se ilumina bajo
 *      el cursor (en reposo, un destello lo recorre solo).
 *   5. Barra inferior: copyright y «volver arriba» con anillo de progreso de
 *      scroll.
 * Estilos en index.css, clases `pf-footer*`; solo tokens `--color-brand-*`.
 * El seguimiento del cursor y del scroll escribe variables CSS directamente en
 * los nodos: no provoca renders. Con movimiento reducido no se engancha el
 * cursor y la marquesina y los destellos quedan quietos.
 *
 * ENLACES: el acceso de los gestores es por puertas `/a/:slug`, no hay un login
 * público genérico, así que NO se enlaza ningún «Acceder». Las columnas de la
 * página usan anclas reales (`#publicados`, `#como-funciona`, `#faq`). Los
 * enlaces de información (privacidad, términos, contacto) se rellenan en `SITE`:
 * solo se pintan los que tengan URL, para no dejar enlaces muertos.
 */

const SITE = {
  // Nombre para el © y el wordmark gigante (vacío = se usa `copy.wordmark`).
  name: "",
  // Rellenar con la URL real (ruta interna, https:// o mailto:). Vacío = no se muestra.
  privacyUrl: "",
  termsUrl: "",
  contactUrl: "",
};

const COPY = {
  es: {
    wordmark: "Encuestas",
    tagline: "Encuestas y formularios sencillos, seguros y bien diseñados.",
    ctaTitle: "¿Listo para participar?",
    ctaText: "Elige una encuesta y responde en minutos.",
    ctaButton: "Ver encuestas",
    explore: "Explorar",
    directLinks: "Enlaces directos",
    modes: "Modalidades",
    info: "Información",
    pages: [
      { id: "publicados", label: "Encuestas publicadas" },
      { id: "como-funciona", label: "Cómo funciona" },
      { id: "faq", label: "Preguntas frecuentes" },
    ],
    externalLinks: [
      { label: "CubaGob", href: "https://www.cubagob.gob.cu" },
      { label: "Soberanía", href: "https://www.soberania.gob.cu" },
      { label: "Participación Ciudadana", href: "https://www.cubadebate.cu" },
    ],
    modeList: [
      { Icon: Globe, label: "Públicas", hint: "sin cuenta" },
      { Icon: ShieldCheck, label: "Privadas", hint: "con tu identidad" },
      { Icon: EyeOff, label: "Anónimas", hint: "si no te identificas" },
    ],
    words: ["Públicas", "Privadas", "Anónimas", "Seguras", "Sencillas"],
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
    wordmark: "Surveys",
    tagline: "Simple, secure and well-designed surveys and forms.",
    ctaTitle: "Ready to take part?",
    ctaText: "Pick a survey and answer in minutes.",
    ctaButton: "Browse surveys",
    explore: "Explore",
    directLinks: "Direct links",
    modes: "Ways to take part",
    info: "Information",
    pages: [
      { id: "publicados", label: "Published surveys" },
      { id: "como-funciona", label: "How it works" },
      { id: "faq", label: "FAQ" },
    ],
    externalLinks: [
      { label: "Citizen Portal", href: "https://www.gob.cu" },
      { label: "Presidency of Cuba", href: "https://www.presidencia.gob.cu" },
      { label: "Cubadebate", href: "https://www.cubadebate.cu" },
    ],
    modeList: [
      { Icon: Globe, label: "Public", hint: "no account" },
      { Icon: ShieldCheck, label: "Private", hint: "with your identity" },
      { Icon: EyeOff, label: "Anonymous", hint: "if you don't identify yourself" },
    ],
    words: ["Public", "Private", "Anonymous", "Secure", "Simple"],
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

function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function PublicFooter() {
  const { language } = useLanguage();
  const copy = COPY[language === "es" ? "es" : "en"];
  const year = new Date().getFullYear();
  const footerRef = useRef(null);
  const wordmarkRef = useRef(null);
  const topRef = useRef(null);

  const infoLinks = [
    { key: "privacy", label: copy.privacy, href: SITE.privacyUrl },
    { key: "terms", label: copy.terms, href: SITE.termsUrl },
    { key: "contact", label: copy.contact, href: SITE.contactUrl },
  ].filter((link) => link.href);

  // Progreso de scroll → anillo del botón «volver arriba» (`--sp`, 0…1).
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      topRef.current?.style.setProperty("--sp", progress.toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Foco de luz del pie y del wordmark bajo el cursor (solo con ratón).
  const handlePointerMove = (event) => {
    if ((event.pointerType && event.pointerType !== "mouse") || prefersReducedMotion()) return;
    const footer = footerRef.current;
    if (!footer) return;
    const rect = footer.getBoundingClientRect();
    footer.style.setProperty("--fx", `${event.clientX - rect.left}px`);
    footer.style.setProperty("--fy", `${event.clientY - rect.top}px`);
    footer.setAttribute("data-pointer", "true");
    const mark = wordmarkRef.current;
    if (mark) {
      const markRect = mark.getBoundingClientRect();
      mark.style.setProperty("--wx", `${event.clientX - markRect.left}px`);
      mark.style.setProperty("--wy", `${event.clientY - markRect.top}px`);
    }
  };

  const handlePointerLeave = () => {
    const footer = footerRef.current;
    if (!footer) return;
    footer.removeAttribute("data-pointer");
    footer.style.removeProperty("--fx");
    footer.style.removeProperty("--fy");
  };

  const goTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  const word = SITE.name || copy.wordmark;

  return (
    <footer
      ref={footerRef}
      className="pf-footer"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <span className="pf-footer-aurora pf-footer-aurora--a" aria-hidden="true" />
      <span className="pf-footer-aurora pf-footer-aurora--b" aria-hidden="true" />
      <span className="pf-footer-grid-bg" aria-hidden="true" />
      <span className="pf-footer-rim" aria-hidden="true" />

      <div className="pf-footer-inner">
        {/* 1 · Llamada a la acción */}
        <div className="pf-cta">
          <span className="pf-cta-orb" aria-hidden="true" />
          <div className="pf-cta-copy">
            <h2 className="pf-cta-title" style={{ fontFamily: "var(--font-display)" }}>
              {copy.ctaTitle}
            </h2>
            <p className="pf-cta-text">{copy.ctaText}</p>
          </div>
          <a href="#publicados" className="pf-cta-btn" onClick={(event) => scrollToId(event, "publicados")}>
            {copy.ctaButton}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        {/* 2 · Rejilla de columnas */}
        <div className="pf-footer-grid">
          <div className="pf-footer-brand">
            <Logo size={36} tone="dark" />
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
                    <ArrowRight className="pf-footer-link-arrow h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="pf-footer-col" aria-label={`${copy.nav}: ${copy.directLinks}`}>
            <h2 className="pf-footer-title">{copy.directLinks}</h2>
            <ul>
              {copy.externalLinks.map(({ label, href }) => (
                <li key={href}>
                  <a href={href} className="pf-footer-link pf-footer-link--external" target="_blank" rel="noopener noreferrer">
                    {label}
                    <ArrowUpRight className="pf-footer-link-arrow h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="pf-footer-col">
            <h2 className="pf-footer-title">{copy.modes}</h2>
            <ul className="pf-modes">
              {copy.modeList.map(({ Icon, label, hint }) => (
                <li key={label}>
                  <span className="pf-mode-icon" aria-hidden="true">
                    <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <span>{hint}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {infoLinks.length > 0 && (
            <nav className="pf-footer-col" aria-label={`${copy.nav}: ${copy.info}`}>
              <h2 className="pf-footer-title">{copy.info}</h2>
              <ul>
                {infoLinks.map(({ key, label, href }) => (
                  <li key={key}>
                    <a href={href} className="pf-footer-link">
                      {label}
                      <ArrowRight className="pf-footer-link-arrow h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>

        {/* 3 · Marquesina (decorativa) */}
        <div className="pf-marquee" aria-hidden="true">
          <div className="pf-marquee-track">
            {[0, 1].map((copyIndex) => (
              <ul key={copyIndex}>
                {copy.words.map((w) => (
                  <li key={w}>
                    {w}
                    <span className="pf-marquee-dot" />
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>

        {/* 4 · Wordmark gigante (decorativo): contorno + relleno que se ilumina */}
        <div ref={wordmarkRef} className="pf-wordmark" aria-hidden="true">
          <span className="pf-wordmark-line">{word}</span>
          <span className="pf-wordmark-fill">{word}</span>
        </div>

        {/* 5 · Barra inferior */}
        <div className="pf-footer-bar">
          <p>
            © {year}
            {SITE.name ? ` ${SITE.name}.` : "."} {copy.rights}
          </p>
          <button ref={topRef} type="button" className="pf-top" onClick={goTop} aria-label={copy.top}>
            <svg className="pf-top-ring" viewBox="0 0 36 36" aria-hidden="true">
              <circle className="pf-top-track" cx="18" cy="18" r="16" />
              <circle className="pf-top-bar" cx="18" cy="18" r="16" />
            </svg>
            <ArrowUp className="pf-top-arrow h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}

export default PublicFooter;
