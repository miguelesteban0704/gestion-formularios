import { cn } from "../../lib/utils.js";

/* ═══════════════════════════════════════════════════════════════════════
   Botón de purga con el mismo acabado que «Ejecutar purga manual» de
   Bitácora (`AUDIT_BTN_CSS` / `AudGlow` / `PurgeButton` en `pages/admin/Audit.jsx`).

   Se copia el CSS aquí para no tocar el módulo de la bitácora ni cambiar su
   comportamiento; los nombres de clase `aud-*` son los mismos, así que si
   alguna vez ambos se montan juntos los estilos no se pisan.
   ═══════════════════════════════════════════════════════════════════════ */
export const SESSIONS_PURGE_CSS = `
@property --aud-angle{syntax:"<angle>";inherits:false;initial-value:0deg}
@keyframes aud-orbit{to{--aud-angle:360deg}}
@keyframes aud-ping{0%{transform:scale(1);opacity:.6}80%,100%{transform:scale(2.8);opacity:0}}
@keyframes aud-spin{to{transform:rotate(360deg)}}
@keyframes aud-bar{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}

.aud-wrap{--accent:var(--color-brand-500,#6366f1)}
.aud-wrap.aud-danger{--accent:var(--color-danger,#ef4444)}

.aud-aura{background:color-mix(in srgb,var(--accent) 15%,transparent)}
.aud-wrap:has(.aud-btn:disabled) .aud-aura{opacity:0!important}

.aud-btn{
  --aud-edge:color-mix(in srgb,var(--accent) 34%,var(--border,rgba(120,120,140,.35)));
  position:relative;isolation:isolate;cursor:pointer;
  -webkit-tap-highlight-color:transparent;
  box-shadow:0 1px 1px rgba(15,23,42,.04),inset 0 1px 0 rgba(255,255,255,.22);
  transition:transform .15s ease-out,box-shadow .15s ease-out,opacity .15s ease-out;
}
.aud-clip{position:absolute;inset:0;z-index:0;overflow:hidden;border-radius:inherit;pointer-events:none}

.aud-btn::before,.aud-btn::after{
  content:"";position:absolute;inset:-1px;z-index:2;padding:1px;border-radius:inherit;pointer-events:none;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  mask-composite:exclude;
}
.aud-btn::before{background:var(--aud-edge);transition:opacity .15s ease-out}
.aud-btn::after{
  background:conic-gradient(from var(--aud-angle),transparent 0 52%,var(--accent) 80%,color-mix(in srgb,var(--accent) 35%,#fff) 100%);
  opacity:0;transition:opacity .15s ease-out;animation:aud-orbit 2.6s linear infinite;
}
.aud-btn:not(:disabled):hover::after,.aud-btn:focus-visible::after,.aud-btn[aria-busy="true"]::after{opacity:1}
.aud-btn.aud-danger:not(:disabled):hover::before,.aud-btn.aud-danger:focus-visible::before,.aud-btn.aud-danger[aria-busy="true"]::before{
  background:color-mix(in srgb,var(--accent) 60%,transparent);
}
.aud-btn.aud-danger::after{display:none}

.aud-btn:not(:disabled):hover{
  transform:translateY(-1px);
  box-shadow:0 4px 12px -6px color-mix(in srgb,var(--accent) 28%,transparent),0 1px 1px rgba(15,23,42,.04),inset 0 1px 0 rgba(255,255,255,.22);
}
.aud-btn:not(:disabled):active{transform:scale(.97)}

.aud-btn:focus-visible{
  outline:none;
  box-shadow:0 0 0 1px var(--color-surface,#fff),0 0 0 3px color-mix(in srgb,var(--accent) 30%,transparent),0 1px 1px rgba(15,23,42,.04),inset 0 1px 0 rgba(255,255,255,.22);
}

.aud-btn:disabled{opacity:.6;cursor:not-allowed;box-shadow:none;transform:none}
.aud-btn[aria-busy="true"]{cursor:wait}

.aud-chip,.aud-text{position:relative;z-index:1}
.aud-chip{
  display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:9px;
  color:var(--accent);
  background:color-mix(in srgb,var(--accent) 13%,transparent);
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 24%,transparent);
  transition:background .15s ease-out,color .15s ease-out,box-shadow .15s ease-out;
}
.aud-btn:not(:disabled):hover .aud-chip,.aud-btn[aria-busy="true"] .aud-chip{
  background:var(--accent);color:#fff;box-shadow:inset 0 0 0 1px transparent;
}
.aud-label{transition:color .15s ease-out}
.aud-btn.aud-danger:not(:disabled):hover .aud-label{color:var(--accent)}

.aud-sheen,.aud-wash,.aud-bar{position:absolute;pointer-events:none}
.aud-sheen,.aud-wash{z-index:0}
.aud-sheen{
  top:0;bottom:0;left:-40%;width:40%;
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.38),transparent);
  transform:skewX(-18deg);transition:transform .45s cubic-bezier(.23,1,.32,1);
}
.aud-btn:not(:disabled):hover .aud-sheen{transform:skewX(-18deg) translateX(430%)}

.aud-wash{
  inset:0;transform:scaleX(0);transform-origin:left;
  background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 22%,transparent),color-mix(in srgb,var(--accent) 6%,transparent) 70%,transparent);
  transition:transform .15s ease-out;
}
.aud-btn:not(:disabled):hover .aud-wash,.aud-btn[aria-busy="true"] .aud-wash{transform:scaleX(1)}

.aud-rot,.aud-trash,.aud-scale{transition:transform .15s ease-out}
.aud-btn:not(:disabled):hover .aud-rot{transform:rotate(90deg) scale(1.1)}
.aud-btn:not(:disabled):hover .aud-trash{transform:scale(1.1)}
.aud-btn:not(:disabled):hover .aud-scale{transform:scale(1.1)}
.aud-spin{animation:aud-spin .9s linear infinite}
.aud-btn[aria-busy="true"] .aud-rot{transform:none;animation:aud-spin .8s linear infinite}

.aud-live{
  position:absolute;top:-3px;right:-3px;width:9px;height:9px;border-radius:999px;
  background:var(--color-success,#22c55e);
  box-shadow:0 0 0 2px var(--color-surface-2,#fff);
}
.aud-live::after{
  content:"";position:absolute;inset:0;border-radius:inherit;background:inherit;
  animation:aud-ping 1.8s cubic-bezier(0,0,.2,1) infinite;
}

.aud-lid{transform-origin:4px 6px;transition:transform .15s ease-out}
.aud-btn:not(:disabled):hover .aud-lid{transform:translateY(-1.5px) rotate(-16deg)}

.aud-bar{
  left:0;bottom:0;z-index:3;height:2px;width:40%;
  background:linear-gradient(90deg,transparent,var(--accent),transparent);
  animation:aud-bar 1.1s ease-in-out infinite;
}

@media (prefers-reduced-motion:reduce){
  .aud-btn,.aud-btn *,.aud-btn::before,.aud-btn::after,.aud-aura{animation:none!important;transition:none!important}
  .aud-btn:not(:disabled):hover,.aud-btn:not(:disabled):active{transform:none}
}
`;

const SESSIONS_PURGE_BASE =
  "aud-btn inline-flex h-10 items-center gap-2.5 rounded-[14px] border border-transparent bg-surface-2/70 backdrop-blur-md pl-1 pr-1 text-left sm:pr-4";

function AudGlow({ danger = false, children }) {
  return (
    <div className={cn("aud-wrap group relative inline-flex", danger && "aud-danger")}>
      <span
        className="aud-aura pointer-events-none absolute -inset-1 rounded-[18px] opacity-0 blur-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
        aria-hidden="true"
      />
      {children}
    </div>
  );
}

/* Papelera con tapa que se levanta al hover (misma geometría que la de Bitácora). */
function TrashLidIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("aud-trash", className)}
      aria-hidden="true"
    >
      <g className="aud-lid">
        <path d="M3 6h18" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      </g>
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

/**
 * Botón «Purgar sesiones antiguas» con el diseño de la purga manual de
 * Bitácora. `busy` deshabilita y muestra el spinner; el callback se dispara
 * una sola vez por clic (la confirmación la pide el llamante).
 */
export function SessionsPurgeButton({ busy, onPress, label, subtitle, title }) {
  return (
    <AudGlow danger>
      <button
        type="button"
        onClick={onPress}
        disabled={busy}
        aria-busy={busy}
        aria-label={label}
        title={title}
        className={cn(SESSIONS_PURGE_BASE, "aud-danger")}
      >
        <span className="aud-clip" aria-hidden="true">
          <span className="aud-wash" />
          {busy && <span className="aud-bar" />}
        </span>
        <span className="aud-chip">
          {busy ? (
            <svg className="aud-spin h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path
                className="opacity-90"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          ) : (
            <TrashLidIcon className="h-4 w-4" />
          )}
        </span>
        <span className="aud-text hidden flex-col items-start leading-none sm:flex">
          <span className="aud-label whitespace-nowrap text-xs font-semibold text-ink">{label}</span>
          <span className="mt-1 whitespace-nowrap text-[10px] font-medium text-ink-muted">{subtitle}</span>
        </span>
      </button>
    </AudGlow>
  );
}