import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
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
import "./homehelp.css";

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
    faqText: "Respuestas rápidas sobre cómo participar en las encuestas.",
    faqSearch: "Buscar en la ayuda…",
    faqCount: "{n} respuestas",
    faqEmpty: "No encontramos nada con ese término",
    faqEmptySub: "Prueba con otra palabra o explora las encuestas.",
    faqClear: "Borrar búsqueda",
    faq: [
      {
        category: "Participación y acceso",
        items: [
          { q: "¿Necesito una cuenta para responder?", a: "No en las encuestas públicas. Las privadas piden verificar tu identidad con el proveedor de acceso." },
          { q: "¿Cómo distingo una encuesta pública de una privada?", a: "Usa los filtros del catálogo: puedes ver todas, solo las públicas o las que requieren autenticación." },
          { q: "¿Puedo buscar una encuesta concreta?", a: "Sí, con el buscador del catálogo, por título." },
          { q: "¿Tiene algún costo responder una encuesta?", a: "No, la participación en las encuestas publicadas en la plataforma es gratuita." },
          { q: "¿Puedo responder una encuesta desde el teléfono o la computadora?", a: "Sí, los formularios están diseñados para adaptarse a distintos tamaños de pantalla y navegadores modernos, aunque la experiencia exacta puede variar según el diseño elegido por quien publica la encuesta." },
          { q: "¿Qué hago si una encuesta no está disponible o ya cerró?", a: "El acceso depende del estado y la vigencia que defina la entidad o persona organizadora; si el enlace no admite respuestas, conviene contactar directamente con quien lo compartió." },
        ],
      },
      {
        category: "Completado y envío",
        items: [
          { q: "¿Cuánto tiempo me toma responder o puedo pausarlo?", a: "La duración depende de la extensión del formulario. Si cierras la pestaña o pierdes la señal antes de terminar, es posible que debas volver a completar las secciones que no se hayan confirmado al enviar." },
          { q: "¿Cómo sé que mi participación quedó registrada?", a: "Al finalizar, la plataforma muestra una pantalla o mensaje de confirmación; si no aparece, revisa tu conexión e intenta enviar nuevamente." },
          { q: "¿Puedo corregir o retirar una respuesta después de enviarla?", a: "Por regla general, los envíos se consolidan para su análisis y no se editan desde el formulario; si hubo un error relevante, solicita asistencia a la administración responsable de la encuesta." },
        ],
      },
      {
        category: "Privacidad y uso de la información",
        items: [
          { q: "¿Mis respuestas son anónimas?", a: "Si respondes sin identificarte, se registran como anónimas. En las encuestas privadas puede constar tu identidad verificada." },
          { q: "¿Quién puede ver los resultados de la encuesta?", a: "El alcance de publicación lo determina la organización convocante: en algunos casos se comparten resúmenes generales y, en otros, el acceso se limita a equipos autorizados." },
          { q: "¿Cómo se resguarda la información que comparto?", a: "Los datos se tratan bajo los criterios de seguridad, confidencialidad y conservación establecidos por el portal o la entidad que administra el formulario." },
        ],
      },
      {
        category: "Ayuda y soporte",
        items: [
          { q: "¿Dónde puedo reportar un error técnico durante el llenado?", a: "Si encuentras fallos de carga, bloqueos o problemas de visualización, anota el enlace de la encuesta y el momento aproximado del fallo para reportarlo al canal de soporte correspondiente." },
        ],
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
    faqText: "Quick answers about taking part in the surveys.",
    faqSearch: "Search help…",
    faqCount: "{n} answers",
    faqEmpty: "We couldn't find anything for that term",
    faqEmptySub: "Try another word or browse the surveys.",
    faqClear: "Clear search",
    faq: [
      {
        category: "Participation and access",
        items: [
          { q: "Do I need an account to answer?", a: "Not for public surveys. Private ones ask you to verify your identity with the access provider." },
          { q: "How do I tell a public survey from a private one?", a: "Use the catalog filters: you can see all of them, only public ones or those requiring authentication." },
          { q: "Can I look for a specific survey?", a: "Yes, with the catalog search box, by title." },
          { q: "Is there any cost to answer a survey?", a: "No, taking part in surveys published on the platform is free." },
          { q: "Can I answer a survey from a phone or a computer?", a: "Yes, forms are designed to adapt to different screen sizes and modern browsers, although the exact experience may vary depending on the design chosen by whoever publishes the survey." },
          { q: "What should I do if a survey is unavailable or has already closed?", a: "Access depends on the status and validity set by the entity or organizer; if the link does not accept responses, it is best to contact the person who shared it directly." },
        ],
      },
      {
        category: "Completion and submission",
        items: [
          { q: "How long does it take to answer, or can I pause?", a: "The duration depends on the length of the form. If you close the tab or lose your signal before finishing, you may have to complete the sections that were not confirmed when you submitted." },
          { q: "How can I tell that my participation was recorded?", a: "When you finish, the platform shows a confirmation screen or message; if it does not appear, check your connection and try to submit again." },
          { q: "Can I correct or withdraw an answer after submitting?", a: "As a rule, submissions are finalized for analysis and are not edited from the form; if there was a relevant error, request assistance from the administration responsible for the survey." },
        ],
      },
      {
        category: "Privacy and use of information",
        items: [
          { q: "Are my answers anonymous?", a: "If you answer without identifying yourself, they are recorded as anonymous. In private surveys your verified identity may be recorded." },
          { q: "Who can see the survey results?", a: "The publication scope is determined by the inviting organization: in some cases general summaries are shared, and in others access is limited to authorized teams." },
          { q: "How is the information I share protected?", a: "Data is handled under the security, confidentiality and retention standards established by the portal or the entity that administers the form." },
        ],
      },
      {
        category: "Help and support",
        items: [
          { q: "Where can I report a technical error while filling out the form?", a: "If you find loading failures, freezes or display problems, note the survey link and the approximate time of the failure to report it to the relevant support channel." },
        ],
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

/* ── Utilidades ligeras para «Cómo funciona» y «Ayuda» ───────────────────
   Sin librerías de animación: un único IntersectionObserver por sección
   decide dos cosas — `seen` (ya se vio: arranca la coreografía, una sola vez)
   y `live` (está en pantalla: los bucles se reanudan; fuera, se pausan por
   CSS con `animation-play-state`). Así nada anima fuera de la vista. */
function useSectionLife() {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true);
      setLive(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        setLive(entry.isIntersecting);
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, seen, live };
}

/** Foco de luz que sigue al puntero dentro de una tarjeta (solo ratón, 1 rAF por movimiento). */
function useSpotlight() {
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return useCallback((event) => {
    if (event.pointerType && event.pointerType !== "mouse") return;
    const card = event.target.closest?.("[data-spot]");
    if (!card) return;
    const { clientX: x, clientY: y } = event;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${x - r.left}px`);
      card.style.setProperty("--my", `${y - r.top}px`);
    });
  }, []);
}

const norm = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/* ── Cómo funciona · "Journey Rail" ───────────────────────────────────────
   Tres pasos sobre un carril que se enciende de izquierda a derecha. Cada
   tarjeta lleva una mini-escena CSS (buscar → responder → enviar) que se
   reproduce una vez al entrar en pantalla. */
function ArtPick() {
  return (
    <div className="hs-art hs-art--pick" aria-hidden="true">
      <span className="hs-search">
        <Search className="h-3.5 w-3.5" strokeWidth={2.4} />
        <span className="hs-typed" />
        <i className="hs-caret" />
      </span>
      <ul className="hs-results">
        {[0, 1, 2].map((k) => (
          <li key={k} className={k === 1 ? "hs-res is-pick" : "hs-res"} style={{ "--k": k }}>
            <span className="hs-res-dot" />
            <span className="hs-res-lines"><b /><i /></span>
            {k === 1 && <ArrowRight className="hs-res-go h-3.5 w-3.5" strokeWidth={2.6} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ArtAnswer() {
  return (
    <div className="hs-art hs-art--answer" aria-hidden="true">
      <span className="hs-prog"><i /></span>
      <span className="hs-q" />
      {[0, 1].map((k) => (
        <span key={k} className={k === 1 ? "hs-opt is-pick" : "hs-opt"}>
          <span className="hs-radio"><i /></span>
          <b style={{ width: k ? "58%" : "42%" }} />
        </span>
      ))}
      <span className="hs-stars">
        {[0, 1, 2, 3, 4].map((k) => (
          <Star key={k} className="hs-star" style={{ "--k": k }} strokeWidth={1.8} />
        ))}
      </span>
    </div>
  );
}

function ArtSend({ label }) {
  return (
    <div className="hs-art hs-art--send" aria-hidden="true">
      <span className="hs-burst">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
          <i key={k} style={{ "--a": `${k * 45}deg`, "--c": k % 2 ? "var(--color-success)" : "var(--color-brand-400)" }} />
        ))}
      </span>
      <span className="hs-ring" />
      <span className="hs-send">
        <span className="hs-send-ico">
          <Send className="hs-send-a h-4 w-4" strokeWidth={2.2} />
          <Check className="hs-send-b h-4 w-4" strokeWidth={3.2} />
        </span>
        <span>{label}</span>
      </span>
    </div>
  );
}

export function HomeSteps() {
  const copy = useHomeCopy();
  const { ref, seen, live } = useSectionLife();
  const onMove = useSpotlight();
  const arts = [<ArtPick key="p" />, <ArtAnswer key="a" />, <ArtSend key="s" label={copy.steps[2].title} />];

  return (
    <section
      ref={ref}
      id="como-funciona"
      className="pf-section hs"
      data-in={seen ? "true" : "false"}
      data-live={live ? "true" : "false"}
      aria-labelledby="pf-steps-title"
    >
      <header className="hs-head">
        <span className="hs-eyebrow"><i />{copy.stepsEyebrow}</span>
        <h2 id="pf-steps-title" className="hs-h2" style={{ fontFamily: "var(--font-display)" }}>{copy.stepsTitle}</h2>
        <p className="hs-lede">{copy.stepsText}</p>
      </header>

      <ol className="hs-track" onPointerMove={onMove}>
        <span className="hs-line" aria-hidden="true"><i /></span>
        {copy.steps.map(({ Icon, title, text }, index) => (
          <li key={title} className="hs-step" style={{ "--i": index }}>
            <span className="hs-node" aria-hidden="true">
              <Icon className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="hs-card" data-spot>
              <span className="hs-num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              {arts[index]}
              <h3 className="hs-title">{title}</h3>
              <p className="hs-text">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ── Ayuda · "Help Desk" ───────────────────────────────────────────────────
   Panel lateral con orbe + acordeón accesible (botones con aria-expanded; la
   altura se anima con grid-template-rows, sin medir nada en JS) y un buscador
   que filtra en el cliente, sin tildes ni mayúsculas. */
export function HomeFaq() {
  const copy = useHomeCopy();
  const { ref, seen, live } = useSectionLife();
  const onMove = useSpotlight();
  const uid = useId();
  const [open, setOpen] = useState(0);
  const [query, setQuery] = useState("");

  // Grupos de categorías con índice global (estado abierto) y posición de
  // visualización (número visible y cascada). Con búsqueda se ocultan las
  // categorías sin coincidencias y se renumeran lo visible.
  const { visibleGroups, flat, openId } = useMemo(() => {
    let cursor = 0;
    const all = copy.faq.map((group, gi) => ({
      ...group,
      gi,
      items: group.items.map((item) => ({ ...item, i: cursor++ })),
    }));

    const term = norm(query.trim());
    const filtered = term
      ? all
          .map((group) => ({
            ...group,
            items: group.items.filter((f) => norm(`${f.q} ${f.a}`).includes(term)),
          }))
          .filter((group) => group.items.length > 0)
      : all;

    let display = 0;
    const visibleGroups = filtered.map((group) => ({
      ...group,
      items: group.items.map((f) => ({ ...f, n: display++ })),
    }));
    const flat = visibleGroups.flatMap((group) => group.items);

    // Se abre la primera coincidencia solo si la abierta quedó filtrada; si el
    // usuario cerró a propósito (open = null) se respeta el cierre.
    const openVisible = open !== null && flat.some((f) => f.i === open);
    const openFilteredOut = term !== "" && open !== null && !openVisible;
    const openId = openVisible ? open : openFilteredOut ? flat[0]?.i ?? null : open;

    return { visibleGroups, flat, openId };
  }, [copy, query, open]);

  return (
    <section
      ref={ref}
      id="faq"
      className="pf-section hf"
      data-in={seen ? "true" : "false"}
      data-live={live ? "true" : "false"}
      aria-labelledby="pf-faq-title"
    >
      <div className="hf-grid">
        <aside className="hf-side">
          <div className="hf-orb" aria-hidden="true">
            <span className="hf-ring hf-ring--a"><i /></span>
            <span className="hf-ring hf-ring--b"><i /><i /></span>
            <span className="hf-core">?</span>
          </div>
          <span className="hs-eyebrow"><i />{copy.faqEyebrow}</span>
          <h2 id="pf-faq-title" className="hs-h2 hf-h2" style={{ fontFamily: "var(--font-display)" }}>{copy.faqTitle}</h2>
          <p className="hs-lede">{copy.faqText}</p>
          <a href="#publicados" className="hf-cta" onClick={(event) => scrollToId(event, "publicados")}>
            {copy.bannerCta}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </aside>

        <div className="hf-main">
          <div className="hf-search">
            <Search className="hf-search-ico h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }}
              placeholder={copy.faqSearch}
              aria-label={copy.faqSearch}
              autoComplete="off"
              spellCheck={false}
              className="hf-input"
            />
            <span className="hf-count" aria-live="polite">{copy.faqCount.replace("{n}", String(flat.length))}</span>
          </div>

          <div className="hf-list" onPointerMove={onMove}>
            {visibleGroups.map((group) => (
              <div key={group.gi} className="hf-group">
                <div className="hf-cat">{group.category}</div>
                {group.items.map((f) => {
                  const isOpen = openId === f.i;
                  const bid = `${uid}-q${f.i}`;
                  const pid = `${uid}-a${f.i}`;
                  return (
                    <div key={f.i} className="hf-item" data-open={isOpen ? "true" : "false"} data-spot style={{ "--n": f.n }}>
                      <h3 className="hf-h3">
                        <button
                          type="button"
                          id={bid}
                          className="hf-q"
                          aria-expanded={isOpen}
                          aria-controls={pid}
                          onClick={() => setOpen(isOpen ? null : f.i)}
                        >
                          <span className="hf-n" aria-hidden="true">{String(f.n + 1).padStart(2, "0")}</span>
                          <span className="hf-qt">{f.q}</span>
                          <span className="hf-plus" aria-hidden="true"><i /><i /></span>
                        </button>
                      </h3>
                      <div id={pid} role="region" aria-labelledby={bid} className="hf-a">
                        <div><p>{f.a}</p></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

            {flat.length === 0 && (
              <div className="hf-empty" role="status">
                <span className="hf-empty-ico" aria-hidden="true"><Search className="h-5 w-5" strokeWidth={1.8} /></span>
                <strong>{copy.faqEmpty}</strong>
                <span>{copy.faqEmptySub}</span>
                <button type="button" className="hf-clear" onClick={() => setQuery("")}>{copy.faqClear}</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
