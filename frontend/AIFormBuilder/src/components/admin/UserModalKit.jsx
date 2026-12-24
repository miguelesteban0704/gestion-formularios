import { Building2, Check, UserPlus, ShieldCheck } from "lucide-react";

/* ═══════════════════════════════════════════════════════════════════════
   Kit visual del modal de usuario — "Identity Forge" (prefijo um-).
   Solo presentación: no conoce el formulario ni el backend. Los estilos
   viven en usermodal.css.
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * Cabecera viva: el avatar se "forja" a medida que se rellena el formulario.
 * El anillo cónico es el progreso (done/total) y la inicial sigue al nombre.
 */
export function UserModalHero({ name, email, roleLabel, entity, icon: EmptyIcon = UserPlus, mono = false, superAdmin = false, done, total, label }) {
  const initial = String(name || "").trim().charAt(0).toUpperCase();
  const pct = total ? Math.round((done / total) * 100) : 0;
  const ready = total > 0 && done === total;

  return (
    <div className="um-hero" data-ready={ready ? "true" : undefined} data-gold={superAdmin ? "true" : undefined}>
      <span className="um-hero-glow" aria-hidden="true" />
      <div className="um-avatar" style={{ "--um-p": `${pct}%` }} aria-hidden="true">
        <span className="um-avatar-ring" />
        <span className="um-avatar-core">
          {initial ? (
            <span key={initial} className="um-initial">{initial}</span>
          ) : superAdmin ? (
            <ShieldCheck className="h-6 w-6" strokeWidth={1.8} />
          ) : (
            <EmptyIcon className="h-6 w-6" strokeWidth={1.8} />
          )}
        </span>
        {ready && <Check className="um-avatar-ok h-3 w-3" strokeWidth={3.4} />}
      </div>

      <div className="um-hero-text">
        <p className="um-hero-name">{name?.trim() || "—"}</p>
        <p className={mono ? "um-hero-mail um-mono" : "um-hero-mail"}>{email?.trim() || "—"}</p>
        {(roleLabel || entity) && (
          <span className="um-tags">
            {roleLabel && <span className="um-role">{roleLabel}</span>}
            {entity && (
              <span className="um-entity" title={entity}>
                <Building2 className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
                <span>{entity}</span>
              </span>
            )}
          </span>
        )}
      </div>

      <div className="um-meter" role="img" aria-label={`${label || ""} ${done}/${total}`}>
        <span className="um-meter-num">{done}<small>/{total}</small></span>
        <span className="um-meter-bars" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <i key={i} data-on={i < done ? "true" : undefined} />
          ))}
        </span>
      </div>
    </div>
  );
}

/** Sección numerada con riel vertical; el número pasa a check al completarse. */
export function UserSection({ n, icon: Icon, title, hint, done = false, index = 0, children }) {
  return (
    <section className="um-sec" data-done={done ? "true" : undefined} style={{ "--um-i": index }}>
      <span className="um-num" aria-hidden="true">
        <span className="um-num-n">{n}</span>
        <Check className="um-num-ok h-3.5 w-3.5" strokeWidth={3.2} />
      </span>
      <header className="um-sec-head">
        <h3 className="um-sec-title">
          {Icon && <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />}
          {title}
        </h3>
        {hint && <p className="um-sec-hint">{hint}</p>}
      </header>
      <div className="um-panel">{children}</div>
    </section>
  );
}
