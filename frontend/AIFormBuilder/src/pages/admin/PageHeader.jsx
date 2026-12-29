import "./pageheader.css";

/**
 * "Aurora Masthead": cabecera premium (eyebrow, título, descripción e icono).
 * Pensada para páginas del panel de administración: aire de consola de
 * control, sobria, sin bucles infinitos (solo entra y reacciona al ratón).
 * Mismas props que AdminHeader (`eyebrow`, `title`, `description`, `icon`),
 * así que sirve para cualquier página de admin. Solo CSS: sin JS ni librerías.
 */
const LOG_ROWS = [
  { t: "ok", a: 74, b: 38 },
  { t: "brand", a: 58, b: 46, hot: true },
  { t: "ok", a: 80, b: 30 },
  { t: "warn", a: 52, b: 42 },
  { t: "ok", a: 66, b: 34 },
];

/** variant: "bars" (métricas) | "log" (bitácora) | "people" (cuentas) | "org" (entidades / catálogo) | "link" (URLs de acceso) | "greet" (saludo del panel; usa `tod`: morning | afternoon | evening).
 *  `children` = acciones de la página (p. ej. el botón principal): van bajo la descripción. */
export default function PageHeader({ eyebrow, title, description, icon: Icon, id, variant = "bars", tod = "afternoon", children }) {
  return (
    <header className="ph" aria-labelledby={id}>
      <span className="ph-aurora" aria-hidden="true"><i /><i /><i /></span>
      <span className="ph-grid" aria-hidden="true" />
      <span className="ph-ticks" aria-hidden="true"><i /><i /><i /><i /></span>

      <div className="ph-main">
        <span className="ph-badge" aria-hidden="true">
          <span className="ph-badge-ring" />
          <span className="ph-badge-core">{Icon ? <Icon className="ph-ico" /> : null}</span>
        </span>

        <div className="ph-copy">
          {eyebrow ? (
            <p className="ph-eyebrow"><i aria-hidden="true" />{eyebrow}</p>
          ) : null}
          <h1 id={id} className="ph-title">{title}</h1>
          {description ? <p className="ph-desc">{description}</p> : null}
          {children ? <div className="ph-actions">{children}</div> : null}
        </div>
      </div>

      {variant === "greet" ? (
        <div className="ph-greet" data-tod={tod} aria-hidden="true">
          <span className="ph-orb"><i /></span>
          {[0, 1, 2].map((k) => (
            <span key={k} className={`ph-mini ph-mini--${k}`} style={{ "--k": k }}>
              <b /><i /><i />
            </span>
          ))}
        </div>
      ) : variant === "link" ? (
        <div className="ph-link" aria-hidden="true">
          {[0, 1, 2].map((k) => (
            <span key={k} className={`ph-url ph-url--${k}`} style={{ "--k": k }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 007.1 0l3-3a5 5 0 00-7.1-7.1l-1.7 1.7M14 11a5 5 0 00-7.1 0l-3 3A5 5 0 0011 21l1.7-1.7" /></svg>
              <b>/a/</b>
              <span className="ph-url-mask"><i /><i /><i /><i /><i /><i /></span>
              {k === 0 ? <em className="ph-url-ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg></em> : null}
            </span>
          ))}
        </div>
      ) : variant === "org" ? (
        <div className="ph-org" aria-hidden="true">
          <svg className="ph-org-lines" viewBox="0 0 200 64" fill="none">
            <path d="M100 22V32M30 32H170M30 32V44M100 32V44M170 32V44" pathLength="1" />
          </svg>
          <span className="ph-org-node ph-org-top" style={{ "--k": 0 }} />
          {[0, 1, 2].map((k) => (
            <span key={k} className={`ph-org-node ph-org-c${k}`} style={{ "--k": k + 1 }} />
          ))}
          <div className="ph-org-tags">
            {[0, 1, 2, 3, 4].map((k) => <i key={k} style={{ "--k": k }} />)}
          </div>
        </div>
      ) : variant === "people" ? (
        <div className="ph-people" aria-hidden="true">
          <div className="ph-stack">
            {[0, 1, 2, 3, 4].map((k) => (
              <span key={k} className={`ph-av ph-av--${k}`} style={{ "--k": k }}>
                <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="9" r="4" /><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7z" /></svg>
              </span>
            ))}
            <span className="ph-av ph-av--add" style={{ "--k": 5 }}>+</span>
          </div>
          <div className="ph-roles">
            <i style={{ "--w": "18%" }} /><i style={{ "--w": "30%" }} /><i style={{ "--w": "52%" }} />
          </div>
        </div>
      ) : variant === "log" ? (
        <ol className="ph-log" aria-hidden="true">
          {LOG_ROWS.map((r, k) => (
            <li key={k} className={`ph-log-row is-${r.t}${r.hot ? " is-hot" : ""}`} style={{ "--k": k }}>
              <span className="ph-log-dot" />
              <span className="ph-log-lines"><b style={{ width: `${r.a}%` }} /><i style={{ width: `${r.b}%` }} /></span>
              <span className="ph-log-time" />
            </li>
          ))}
        </ol>
      ) : (
        <div className="ph-viz" aria-hidden="true">
          {[38, 62, 46, 78, 56, 92, 70].map((h, k) => (
            <i key={k} style={{ "--h": `${h}%`, "--k": k }} />
          ))}
          <b />
        </div>
      )}
    </header>
  );
}
