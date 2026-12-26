import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import "./howitworks.css";

/* ═══════════════════════════════════════════════════════════════════════
   «Cómo funciona» — Prism Reel (prefijo hw-).
   Banner con 3 diapositivas e ilustraciones animadas (CSS + SVG, sin
   imágenes ni librerías): 1 · empieza (plantilla o desde cero)
   2 · personaliza y publica  3 · recibe y analiza. Autoplay con barra de progreso por diapositiva;
   se pausa con el ratón/foco, fuera de pantalla, en pestaña oculta, con el
   botón de pausa y siempre con prefers-reduced-motion. Teclado, tabs
   accesibles y deslizar en táctil.
   ═══════════════════════════════════════════════════════════════════════ */

const DURATION = 8000;

const COPY = {
  es: {
    region: "Cómo funciona",
    prev: "Diapositiva anterior",
    next: "Diapositiva siguiente",
    pause: "Pausar",
    play: "Reproducir",
    slides: [
      {
        tab: "Empieza",
        eyebrow: "Paso 1 · Empieza",
        title: "Parte de una plantilla o crea desde cero",
        text: "Elige una plantilla lista para usar o arma tu formulario desde cero en el builder, campo por campo. Tú decides cómo empezar.",
        chips: ["Plantillas listas", "Builder desde cero", "Tú decides"],
      },
      {
        tab: "Personaliza",
        eyebrow: "Paso 2 · Personaliza y publica",
        title: "Ajústalo a tu medida y compártelo con un enlace",
        text: "Arrastra, reordena y cambia el diseño. Publícalo como público o privado, con identidad verificada, y comparte el enlace.",
        chips: ["Arrastrar y soltar", "Público o privado", "Un solo enlace"],
      },
      {
        tab: "Analiza",
        eyebrow: "Paso 3 · Recibe y analiza",
        title: "Mira llegar las respuestas en tiempo real",
        text: "Cada envío aparece al instante con gráficos y métricas. Filtra, exporta y decide con datos claros.",
        chips: ["Tiempo real", "Gráficos", "Exportar"],
      },
    ],
    tpls: ["Satisfacción", "Registro"],
    scratch: "Desde cero",
    useTpl: "Usar plantilla",
    fields: ["Nombre", "Correo", "Valoración"],
    submit: "Enviar",
    newField: "Fecha",
    pub: "Público",
    priv: "Privado",
    publish: "Publicar",
    link: "formulario.app/f/satisfaccion",
    stats: ["Respuestas", "Completado", "Valoración"],
    live: "En vivo",
    newResp: "Nueva respuesta",
  },
  en: {
    region: "How it works",
    prev: "Previous slide",
    next: "Next slide",
    pause: "Pause",
    play: "Play",
    slides: [
      {
        tab: "Start",
        eyebrow: "Step 1 · Start",
        title: "Start from a template or build from scratch",
        text: "Pick a ready-to-use template or build your form from scratch in the builder, field by field. You decide how to start.",
        chips: ["Ready templates", "Builder from scratch", "Your call"],
      },
      {
        tab: "Customize",
        eyebrow: "Step 2 · Customize and publish",
        title: "Make it yours and share it with one link",
        text: "Drag, reorder and restyle. Publish it as public or private with verified identity, and share the link.",
        chips: ["Drag and drop", "Public or private", "One link"],
      },
      {
        tab: "Analyze",
        eyebrow: "Step 3 · Collect and analyze",
        title: "Watch responses arrive in real time",
        text: "Every submission shows up instantly with charts and metrics. Filter, export and decide with clear data.",
        chips: ["Real time", "Charts", "Export"],
      },
    ],
    tpls: ["Satisfaction", "Registration"],
    scratch: "From scratch",
    useTpl: "Use template",
    fields: ["Name", "Email", "Rating"],
    submit: "Submit",
    newField: "Date",
    pub: "Public",
    priv: "Private",
    publish: "Publish",
    link: "formulario.app/f/satisfaction",
    stats: ["Responses", "Completed", "Rating"],
    live: "Live",
    newResp: "New response",
  },
};

const ACCENTS = ["var(--color-brand-500)", "var(--color-info)", "var(--color-success)"];

/* ── iconos mínimos (SVG propio, sin dependencias) ───────────────────── */
function Ico({ name, size = 16, sw = 2 }) {
  const p = {
    spark: <path d="M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />,
    left: <path d="m15 6-6 6 6 6" />,
    right: <path d="m9 6 6 6-6 6" />,
    pause: <><path d="M9 5v14" /><path d="M15 5v14" /></>,
    play: <path d="m8 5 11 7-11 7z" fill="currentColor" />,
    check: <path d="m5 12 5 5 9-10" />,
    grip: <><circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" /></>,
    link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  }[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {p}
    </svg>
  );
}

const Star = ({ on }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" className="hw-star" data-on={on ? "true" : undefined} aria-hidden="true">
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
  </svg>
);

/* ── Ilustración 1: elige una plantilla o parte de cero ──────────────── */
function StageStart({ c }) {
  return (
    <div className="hw-win">
      <div className="hw-win-bar"><i /><i /><i /></div>
      <div className="hw-win-body hw-s1">
        <div className="hw-tpls">
          {c.tpls.map((name, k) => (
            <div key={k} className="hw-tpl" data-pick={k === 0 ? "true" : undefined} style={{ "--k": k }}>
              <span className="hw-tpl-prev" aria-hidden="true">
                <b /><b /><b />
                {k === 0 ? (
                  <span className="hw-tpl-stars">{[0, 1, 2, 3, 4].map((s) => <Star key={s} on={s < 4} />)}</span>
                ) : (
                  <i className="hw-tpl-btn" />
                )}
              </span>
              <span className="hw-tpl-name">{name}</span>
              {k === 0 && <span className="hw-tpl-ok"><Ico name="check" size={12} sw={3.2} /></span>}
            </div>
          ))}
          <div className="hw-tpl hw-tpl--blank" style={{ "--k": 2 }}>
            <span className="hw-plus"><Ico name="plus" size={20} sw={2.2} /></span>
            <span className="hw-tpl-name">{c.scratch}</span>
          </div>
        </div>

        <div className="hw-useRow"><span className="hw-gen-btn">{c.useTpl}</span></div>

        <div className="hw-form">
          {c.fields.slice(0, 2).map((f, k) => (
            <div key={k} className="hw-field" style={{ "--k": k }}>
              <span className="hw-label">{f}</span>
              <span className="hw-input"><b style={{ width: k ? "56%" : "42%" }} /></span>
            </div>
          ))}
          <span className="hw-submit" style={{ "--k": 2 }}>{c.submit}</span>
        </div>

        <svg className="hw-cursor hw-cursor--s1" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M5 3l14 8-6 1.5L10 19z" />
        </svg>
      </div>
    </div>
  );
}

/* ── Ilustración 2: personaliza y publica ────────────────────────────── */
function StagePublish({ c }) {
  return (
    <div className="hw-win">
      <div className="hw-win-bar"><i /><i /><i /></div>
      <div className="hw-win-body hw-s2">
        <div className="hw-palette" aria-hidden="true">
          {["T", "@", "★", "▦"].map((g, k) => <span key={k} className="hw-pal" style={{ "--k": k }}>{g}</span>)}
        </div>

        <div className="hw-canvas">
          {c.fields.map((f, k) => (
            <div key={k} className="hw-card" style={{ "--k": k }}>
              <span className="hw-grip"><Ico name="grip" size={12} /></span>
              <span className="hw-label">{f}</span>
              <span className="hw-input"><b style={{ width: `${40 + k * 12}%` }} /></span>
            </div>
          ))}
          <div className="hw-card hw-card--drop">
            <span className="hw-grip"><Ico name="grip" size={12} /></span>
            <span className="hw-label">{c.newField}</span>
            <span className="hw-input"><b style={{ width: "34%" }} /></span>
          </div>
          <svg className="hw-cursor" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M5 3l14 8-6 1.5L10 19z" />
          </svg>
        </div>

        <div className="hw-pubbar">
          <span className="hw-seg" data-on="pub">
            <i className="hw-seg-thumb" />
            <span className="hw-seg-a">{c.pub}</span>
            <span className="hw-seg-b">{c.priv}</span>
          </span>
          <span className="hw-pub-btn"><span>{c.publish}</span></span>
        </div>

        <div className="hw-linkchip">
          <span className="hw-linkchip-ico"><Ico name="check" size={13} sw={3} /></span>
          <Ico name="link" size={13} />
          <code>{c.link}</code>
        </div>
      </div>
    </div>
  );
}

/* ── Ilustración 3: panel de respuestas en vivo ──────────────────────── */
function StageAnalyze({ c }) {
  const bars = [38, 55, 42, 70, 62, 88, 76];
  const stats = [
    { v: 248, suf: "" },
    { v: 92, suf: "%" },
    { v: 48, suf: "", dec: true },
  ];
  return (
    <div className="hw-win">
      <div className="hw-win-bar"><i /><i /><i /><span className="hw-live"><i />{c.live}</span></div>
      <div className="hw-win-body hw-s3">
        <div className="hw-tiles">
          {stats.map((s, k) => (
            <div key={k} className="hw-tile" style={{ "--k": k }}>
              <span className="hw-tile-label">{c.stats[k]}</span>
              {s.dec ? (
                <b className="hw-static">4.8</b>
              ) : (
                <b className="hw-count" style={{ "--t": s.v }} data-suf={s.suf} />
              )}
            </div>
          ))}
        </div>

        <div className="hw-charts">
          <div className="hw-bars" aria-hidden="true">
            {bars.map((h, k) => <i key={k} style={{ "--h": `${h}%`, "--k": k }} />)}
            <svg className="hw-trend" viewBox="0 0 100 50" preserveAspectRatio="none">
              <polyline points="4,36 20,28 36,32 52,18 68,22 84,8 96,13" />
            </svg>
          </div>
          <div className="hw-donut" aria-hidden="true"><span>92%</span></div>
        </div>

        <ul className="hw-feed">
          {["A", "L", "M"].map((n, k) => (
            <li key={k} className="hw-row" style={{ "--k": k }}>
              <span className="hw-avatar" data-k={k}>{n}</span>
              <span className="hw-row-lines"><b /><i /></span>
              <span className="hw-row-stars">{[0, 1, 2, 3, 4].map((s) => <Star key={s} on={s < 5 - k} />)}</span>
              {k === 0 && <span className="hw-new">{c.newResp}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const STAGES = [StageStart, StagePublish, StageAnalyze];

export function HowItWorksSlider() {
  const { language } = useLanguage();
  const c = COPY[language === "en" ? "en" : "es"];
  const N = c.slides.length;

  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [hover, setHover] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [tabHidden, setTabHidden] = useState(false);
  const [reduce, setReduce] = useState(false);
  const rootRef = useRef(null);
  const tabsRef = useRef([]);
  const drag = useRef(null);

  const go = useCallback(
    (n, d) => {
      const next = (n + N) % N;
      setDir(d ?? (n > i ? 1 : -1));
      setI(next);
    },
    [i, N],
  );

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return undefined;
    const on = () => setReduce(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const on = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  const running = !userPaused && !hover && onScreen && !tabHidden && !reduce;

  const onTabKey = (e) => {
    let n = null;
    if (e.key === "ArrowRight") n = (i + 1) % N;
    else if (e.key === "ArrowLeft") n = (i - 1 + N) % N;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = N - 1;
    if (n === null) return;
    e.preventDefault();
    go(n);
    tabsRef.current[n]?.focus();
  };

  // Deslizar en táctil / arrastrar con puntero.
  const onPointerDown = (e) => {
    if (e.pointerType === "mouse") return;
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) go(i + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  };

  return (
    <section
      ref={rootRef}
      className="hw"
      data-i={i}
      data-dir={dir > 0 ? "next" : "prev"}
      data-run={running ? "true" : "false"}
      data-reduce={reduce ? "true" : undefined}
      style={{ "--hw-c": ACCENTS[i], "--hw-dur": `${DURATION}ms` }}
      aria-roledescription="carousel"
      aria-label={c.region}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHover(false); }}
    >
      <div className="hw-aurora" aria-hidden="true"><i /><i /></div>

      <div
        className="hw-viewport"
        aria-live={running ? "off" : "polite"}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; }}
      >
        {c.slides.map((s, k) => {
          const Stage = STAGES[k];
          const active = k === i;
          return (
            <div
              key={k}
              id={`hw-slide-${k}`}
              role="tabpanel"
              aria-roledescription="slide"
              aria-label={`${k + 1} / ${N}`}
              aria-labelledby={`hw-tab-${k}`}
              aria-hidden={!active}
              className="hw-slide"
              data-active={active ? "true" : "false"}
              style={{ "--hw-c": ACCENTS[k] }}
            >
              <div className="hw-copy">
                <span className="hw-num" aria-hidden="true">0{k + 1}</span>
                <span className="hw-eyebrow"><i />{s.eyebrow}</span>
                <h2 className="hw-title">{s.title}</h2>
                <p className="hw-text">{s.text}</p>
                <ul className="hw-chips">
                  {s.chips.map((ch) => <li key={ch}><Ico name="check" size={12} sw={3} />{ch}</li>)}
                </ul>
              </div>
              <div className="hw-stage" aria-hidden="true">
                <span className="hw-halo" />
                <Stage c={c} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="hw-controls">
        <div className="hw-tabs" role="tablist" aria-label={c.region} onKeyDown={onTabKey}>
          {c.slides.map((s, k) => (
            <button
              key={k}
              ref={(el) => { tabsRef.current[k] = el; }}
              id={`hw-tab-${k}`}
              type="button"
              role="tab"
              aria-selected={k === i}
              aria-controls={`hw-slide-${k}`}
              tabIndex={k === i ? 0 : -1}
              className="hw-tab"
              onClick={() => go(k)}
            >
              <span className="hw-tab-n">0{k + 1}</span>
              <span className="hw-tab-l">{s.tab}</span>
              <span className="hw-track" aria-hidden="true">
                <span
                  className="hw-fill"
                  data-done={k < i ? "true" : undefined}
                  onAnimationEnd={k === i ? () => go(i + 1, 1) : undefined}
                />
              </span>
            </button>
          ))}
        </div>

        <div className="hw-arrows">
          <button type="button" className="hw-btn" aria-label={c.prev} onClick={() => go(i - 1, -1)}><Ico name="left" size={16} /></button>
          <button
            type="button"
            className="hw-btn"
            aria-label={userPaused ? c.play : c.pause}
            aria-pressed={userPaused}
            onClick={() => setUserPaused((v) => !v)}
            disabled={reduce}
          >
            <Ico name={userPaused || reduce ? "play" : "pause"} size={15} />
          </button>
          <button type="button" className="hw-btn" aria-label={c.next} onClick={() => go(i + 1, 1)}><Ico name="right" size={16} /></button>
        </div>
      </div>
    </section>
  );
}

export default HowItWorksSlider;
