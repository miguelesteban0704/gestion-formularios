import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  EyeOff,
  Globe,
  Pencil,
  Search,
  Send,
  ShieldCheck,
  Star,
  Lock,
} from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext.jsx";

/*
 * Cuerpo de la portada pública (`pages/PublishedForms.jsx`): banner, cabecera
 * del catálogo, «cómo funciona» y preguntas frecuentes. Estilos en index.css,
 * clases `pf-*`; todo el color sale de `--color-brand-*` (acento de la cuenta),
 * sin hex. Los textos son locales (es/en): no tocan LanguageContext.
 *
 * Solo se afirma lo que la portada ya hace: responder es público en las
 * encuestas públicas, las privadas piden identidad por el proveedor de acceso,
 * y sin identidad la respuesta se registra como anónima.
 */

const COPY = {
  es: {
    bannerEyebrow: "Encuestas abiertas",
    bannerTitle: "Tu opinión cuenta. Respóndela en minutos.",
    bannerText: "Explora las encuestas publicadas y participa de forma sencilla y segura.",
    bannerCta: "Ver encuestas",
    points: [
      { Icon: Globe, title: "Públicas", text: "Responde sin crear una cuenta." },
      { Icon: ShieldCheck, title: "Privadas", text: "Verificamos tu identidad con tu proveedor de acceso." },
      { Icon: EyeOff, title: "Anónimas", text: "Si no te identificas, tu respuesta se registra como anónima." },
    ],
    catalogEyebrow: "Catálogo",
    catalogTitle: "Encuestas publicadas",
    catalogText: "Elige una y empieza a responder. Puedes buscar por título o filtrar por públicas y privadas.",
    stepsEyebrow: "Paso a paso",
    stepsTitle: "Cómo funciona",
    stepsText: "Tres pasos, sin complicaciones.",
    steps: [
      { Icon: Search, title: "Elige una encuesta", text: "Busca entre las publicadas y abre la que quieras responder." },
      { Icon: Pencil, title: "Responde", text: "Completa las preguntas a tu ritmo. Las públicas no piden cuenta." },
      { Icon: Send, title: "Envía", text: "Listo: tu respuesta queda registrada." },
    ],
    faqEyebrow: "Ayuda",
    faqTitle: "Preguntas frecuentes",
    faq: [
      {
        q: "¿Necesito una cuenta para responder?",
        a: "No en las encuestas públicas. Las privadas piden verificar tu identidad con el proveedor de acceso.",
      },
      {
        q: "¿Mis respuestas son anónimas?",
        a: "Si respondes sin identificarte, se registran como anónimas. En las encuestas privadas puede constar tu identidad verificada.",
      },
      {
        q: "¿Cómo distingo una encuesta pública de una privada?",
        a: "Usa los filtros del catálogo: puedes ver todas, solo las públicas o solo las privadas.",
      },
      {
        q: "¿Puedo buscar una encuesta concreta?",
        a: "Sí, con el buscador del catálogo, por título.",
      },
    ],
  },
  en: {
    bannerEyebrow: "Open surveys",
    bannerTitle: "Your opinion matters. Share it in minutes.",
    bannerText: "Browse the published surveys and take part in a simple, secure way.",
    bannerCta: "Browse surveys",
    points: [
      { Icon: Globe, title: "Public", text: "Answer without creating an account." },
      { Icon: ShieldCheck, title: "Private", text: "We verify your identity with your access provider." },
      { Icon: EyeOff, title: "Anonymous", text: "If you don't identify yourself, your answer is recorded as anonymous." },
    ],
    catalogEyebrow: "Catalog",
    catalogTitle: "Published surveys",
    catalogText: "Pick one and start answering. You can search by title or filter by public and private.",
    stepsEyebrow: "Step by step",
    stepsTitle: "How it works",
    stepsText: "Three steps, no hassle.",
    steps: [
      { Icon: Search, title: "Pick a survey", text: "Browse the published ones and open the one you want to answer." },
      { Icon: Pencil, title: "Answer", text: "Complete the questions at your own pace. Public ones don't ask for an account." },
      { Icon: Send, title: "Submit", text: "Done: your answer is recorded." },
    ],
    faqEyebrow: "Help",
    faqTitle: "Frequently asked questions",
    faq: [
      {
        q: "Do I need an account to answer?",
        a: "Not for public surveys. Private ones ask you to verify your identity with the access provider.",
      },
      {
        q: "Are my answers anonymous?",
        a: "If you answer without identifying yourself, they are recorded as anonymous. In private surveys your verified identity may be recorded.",
      },
      {
        q: "How do I tell a public survey from a private one?",
        a: "Use the catalog filters: you can see all of them, only public ones or only private ones.",
      },
      {
        q: "Can I look for a specific survey?",
        a: "Yes, with the catalog search box, by title.",
      },
    ],
  },
};

export const useHomeCopy = () => {
  const { language } = useLanguage();
  return COPY[language === "es" ? "es" : "en"];
};

/** Desplazamiento suave a un ancla de la página (respeta movimiento reducido). */
export function scrollToId(event, id) {
  const el = document.getElementById(id);
  if (!el) return;
  event?.preventDefault?.();
  let behavior = "smooth";
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) behavior = "auto";
  } catch {
    /* sin matchMedia: se queda en suave */
  }
  el.scrollIntoView({ behavior, block: "start" });
  // Deja el foco en la sección para teclado y lectores de pantalla.
  el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
}

/** Entrada al hacer scroll: sube y aparece una vez. Sin movimiento: estática. */
function Reveal({ children, delay = 0, className }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

/** Cabecera de sección: eyebrow + título + texto. */
export function SectionHead({ eyebrow, title, text, id }) {
  return (
    <Reveal className="pf-head">
      <span className="pf-eyebrow">{eyebrow}</span>
      <h2 id={id} className="pf-h2" style={{ fontFamily: "var(--font-display)" }}>
        {title}
      </h2>
      {text && <p className="pf-lede">{text}</p>}
    </Reveal>
  );
}

/* ── Banner ───────────────────────────────────────────────────────────── */

/** Maqueta animada de un formulario que se rellena solo (decorativa). */
function FormMock() {
  return (
    <div className="pf-mock" aria-hidden="true">
      <div className="pf-mock-card">
        <div className="pf-mock-top">
          <span className="pf-mock-dot" />
          <span className="pf-mock-bar" style={{ width: "42%" }} />
        </div>
        <div className="pf-mock-progress">
          <i />
        </div>

        <div className="pf-mock-q">
          <span className="pf-mock-label" style={{ width: "58%" }} />
          <div className="pf-mock-opts">
            <span className="pf-opt">
              <i />
            </span>
            <span className="pf-opt is-pick">
              <i />
            </span>
            <span className="pf-opt">
              <i />
            </span>
          </div>
        </div>

        <div className="pf-mock-q">
          <span className="pf-mock-label" style={{ width: "40%" }} />
          <div className="pf-mock-stars">
            {[0, 1, 2, 3, 4].map((i) => (
              <Star key={i} className="pf-star" style={{ "--s": i }} strokeWidth={1.8} />
            ))}
          </div>
        </div>

        <div className="pf-mock-q">
          <span className="pf-mock-label" style={{ width: "50%" }} />
          <span className="pf-mock-input">
            <i />
          </span>
        </div>

        <span className="pf-mock-send">
          <Send className="h-3.5 w-3.5" strokeWidth={2.2} />
        </span>
      </div>

      <span className="pf-mock-badge">
        <Check className="h-4 w-4" strokeWidth={3} />
      </span>
      <span className="pf-float pf-float--a">
        <Lock className="h-3.5 w-3.5" strokeWidth={2.2} />
      </span>
      <span className="pf-float pf-float--b">
        <Globe className="h-3.5 w-3.5" strokeWidth={2.2} />
      </span>
    </div>
  );
}

export function HomeBanner() {
  const copy = useHomeCopy();
  return (
    <section className="pf-banner" aria-labelledby="pf-banner-title">
      <span className="pf-banner-grid" aria-hidden="true" />
      <span className="pf-banner-glow pf-banner-glow--a" aria-hidden="true" />
      <span className="pf-banner-glow pf-banner-glow--b" aria-hidden="true" />
      <span className="pf-banner-shine" aria-hidden="true" />

      <div className="pf-banner-copy">
        <span className="pf-banner-eyebrow">
          <span className="pf-live" aria-hidden="true" />
          {copy.bannerEyebrow}
        </span>
        <h2 id="pf-banner-title" className="pf-banner-title" style={{ fontFamily: "var(--font-display)" }}>
          {copy.bannerTitle}
        </h2>
        <p className="pf-banner-text">{copy.bannerText}</p>

        <a href="#publicados" className="pf-banner-cta" onClick={(event) => scrollToId(event, "publicados")}>
          {copy.bannerCta}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>

        <ul className="pf-points">
          {copy.points.map(({ Icon, title, text }) => (
            <li key={title} className="pf-point">
              <span className="pf-point-icon" aria-hidden="true">
                <Icon className="h-4 w-4" strokeWidth={2} />
              </span>
              <span>
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <FormMock />
    </section>
  );
}

/* ── Cómo funciona ────────────────────────────────────────────────────── */
export function HomeSteps() {
  const copy = useHomeCopy();
  return (
    <section id="como-funciona" className="pf-section" aria-labelledby="pf-steps-title">
      <SectionHead eyebrow={copy.stepsEyebrow} title={copy.stepsTitle} text={copy.stepsText} id="pf-steps-title" />
      <ol className="pf-steps">
        {copy.steps.map(({ Icon, title, text }, index) => (
          <li key={title} className="pf-step">
            <Reveal delay={index * 0.1}>
              <div className="pf-step-card">
                <span className="pf-step-num" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="pf-step-icon" aria-hidden="true">
                  <Icon className="h-5 w-5" strokeWidth={1.9} />
                </span>
                <h3 className="pf-step-title">{title}</h3>
                <p className="pf-step-text">{text}</p>
              </div>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ── Preguntas frecuentes ─────────────────────────────────────────────── */
export function HomeFaq() {
  const copy = useHomeCopy();
  return (
    <section id="faq" className="pf-section" aria-labelledby="pf-faq-title">
      <SectionHead eyebrow={copy.faqEyebrow} title={copy.faqTitle} id="pf-faq-title" />
      <Reveal className="pf-faq">
        {copy.faq.map(({ q, a }) => (
          <details key={q} className="pf-faq-item">
            <summary>
              <span>{q}</span>
              <ChevronDown className="pf-faq-chevron h-4 w-4" aria-hidden="true" />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </Reveal>
    </section>
  );
}
