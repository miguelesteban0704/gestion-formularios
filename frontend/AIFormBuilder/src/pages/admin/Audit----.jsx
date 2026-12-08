import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  Building,
  Eye,
  File,
  Files,
  FileText,
  FolderMinus,
  FolderPlus,
  Globe,
  Link,
  Link2,
  LayoutGrid,
  LogIn,
  LogOut,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Settings,
  Terminal,
  User,
  UserPlus,
  UserRound,
  UserX,
  Users as UsersIcon,
  X,
} from "lucide-react";
import { adminApi } from "../../services/index.js";
import { useRoleT } from "../../lib/roleI18n.js";
import { Pill } from "../../components/admin/AdminTable.jsx";
import { AppleSpotlight } from "../../components/ui/apple-spotlight";
import { cn } from "../../lib/utils.js";
import { toast } from "sonner";
import {
  formatAction,
  formatActor,
  formatIP,
  formatDetail,
  isSystemAction,
} from "../../lib/auditFormat.js";
import {
  AdminHeader,
  AdminPanel,
  StatTile,
  notifyError,
} from "../../components/admin/AdminKit.jsx";
import {
  applySpotlightQuery,
  ListSection,
  MetaDot,
  MetaLine,
  RowShell,
  Segmented,
  SpotlightTrigger,
  SummaryBar,
  useSpotlightHotkey,
} from "../../components/admin/ListChrome.jsx";
import { useRealtimeAudit } from "../../hooks/useRealtimeAudit.js";
import { StatusModal } from "../../components/ui/Modal.tsx";

/* Los Prefijos agrupan la bitácora en lecturas de usuario y no son un adorno:
   "user." son cuentas, "entity." el catálogo de entidades, "access_url." los
   enlaces de acceso. Las acciones de sistema (auth.*) no se muestran en la
   vista principal para que la tabla sea legible de un vistazo. */
const GROUP_DEF = [
  { key: "user", labelKey: "auditGroupAccounts", hint: "user.create, user.update, user.delete" },
  { key: "entity", labelKey: "auditGroupEntities", hint: "entity.create, entity.update…" },
  { key: "access_url", labelKey: "auditGroupAccessUrls", hint: "access_url.create, access_url.regenerate…" },
];

// Rejilla de las 4 columnas (Acción | Actor | IP | Detalle): la comparten
// la cabecera de la lista y cada fila, así si cambia un lado, cambian los
// dos y la alineación no se rompe. La fecha viaja en la meta de la acción,
// igual que las fechas en PublicFormCard.
const AUDIT_COLS =
  "lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)_minmax(0,0.7fr)_minmax(0,1.3fr)]";

const TRIGGER_ID = "adm-audit-spotlight-trigger";

const fmtDate = (v) => {
  if (!v) return "-";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString();
};

/** Auditoría de accesos y acciones administrativas (solo lectura). */

/* ═════════════════════════════════════════════════════════════════════════════════════════════════
   Modal de detalle de auditoría — diseño premium/premium glassmorphism.
   ═════════════════════════════════════════════════════════════════════════════════════════════════ */
const DETAIL_MODAL_CSS = `
@property --adm-detail-angle{syntax:"<angle>";inherits:false;initial-value:0deg}
@keyframes adm-detail-orbit{to{--adm-detail-angle:360deg}}
@keyframes adm-detail-fade-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
@keyframes adm-detail-ping{0%{transform:scale(1);opacity:.7}70%,100%{transform:scale(3);opacity:0}}

/* Overlay: fondo profundo con degradado sutil y blur fuerte */
.adm-dl-backdrop{
  position:fixed;inset:0;z-index:9999;
  display:flex;align-items:center;justify-content:center;
  overflow:hidden;
  touch-action:none;
  background:radial-gradient(1200px 800px at 50% -10%,color-mix(in srgb,var(--color-brand-500,#6366f1) 12%,transparent 60%),color-mix(in srgb,var(--color-danger,#ef4444) 8%,transparent));
  backdrop-filter:blur(24px) saturate(180%);
  -webkit-backdrop-filter:blur(24px) saturate(180%);
  animation:adm-detail-fade-in .45s cubic-bezier(.23,1,.32,1) both;
}

/* Contenedor principal: glassmorphism con borde de luz orbital */
.adm-dl-panel{
  position:relative;z-index:10000;
  width:min(700px,92vw);max-height:88vh;
  background:color-mix(in srgb,var(--color-surface-2,#fff) 78%,transparent);
  backdrop-filter:blur(28px) saturate(200%);
  -webkit-backdrop-filter:blur(28px) saturate(200%);
  border:1px solid color-mix(in srgb,var(--border,rgba(120,120,140,.35)) 60%,transparent);
  border-radius:20px;
  box-shadow:0 24px 48px -12px rgba(15,23,42,.35),0 0 0 1px color-mix(in srgb,var(--color-brand-500,#6366f1) 20%,transparent);
  animation:adm-detail-fade-in .5s cubic-bezier(.23,1,.32,1) both;
  overflow:hidden;
  display:flex;flex-direction:column;
}

/* Borde orbital decorativo */
.adm-dl-panel::before{
  content:"";position:absolute;inset:-1px;z-index:0;padding:1px;border-radius:inherit;pointer-events:none;
  background:conic-gradient(from var(--adm-detail-angle),transparent 0 45%,color-mix(in srgb,var(--color-brand-500,#6366f1) 70%,#fff) 100%);
  mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;mask-composite:exclude;
  opacity:0;transition:opacity .3s ease;animation:adm-detail-orbit 3s linear infinite;
}
.adm-dl-panel:hover::before{opacity:.6}

/* Header */
.adm-dl-header{
  position:relative;z-index:2;
  display:flex;flex-direction:column;gap:1rem;
  padding:1.25rem 1.5rem 1rem;
  border-bottom:1px solid color-mix(in srgb,var(--border,rgba(120,120,140,.35)) 40%,transparent);
}

.adm-dl-top{
  display:flex;align-items:center;justify-content:space-between;gap:1rem;
}

.adm-dl-left{
  display:flex;flex-wrap:wrap;align-items:center;gap:.75rem;
}

.adm-dl-badge{
  display:inline-flex;align-items:center;gap:.5rem;
  padding:.35rem .85rem;border-radius:999px;
  font-size:.7rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;
  border:1px solid color-mix(in srgb,currentColor 35%,transparent);
  background:color-mix(in srgb,currentColor 10%,transparent);
  color:currentColor;
}

.adm-dl-date{
  font-size:.72rem;color:color-mix(in srgb,var(--fg-muted,#64748b) 80%,transparent);
  font-variant-numeric:tabular-nums;
}

/* Título de la acción */
.adm-dl-title-row{
  display:flex;align-items:center;gap:.85rem;
}
.adm-dl-title-icon{
  width:34px;height:34px;border-radius:10px;
  display:grid;place-items:center;
  background:color-mix(in srgb,var(--color-brand-500,#6366f1) 15%,transparent);
  color:var(--color-brand-500,#6366f1);
  border:1px solid color-mix(in srgb,var(--color-brand-500,#6366f1) 30%,transparent);
}
.adm-dl-title-icon.muted{background:color-mix(in srgb,var(--fg-muted,#64748b) 12%,transparent);color:var(--fg-muted,#64748b);border-color:color-mix(in srgb,var(--fg-muted,#64748b) 25%,transparent)}
.adm-dl-title{
  font-size:1.05rem;font-weight:700;color:var(--ink,#0f172a);letter-spacing:-.01em;
}
.adm-dl-code{
  font-family:var(--font-mono);font-size:.72rem;color:color-mix(in srgb,var(--fg-muted,#64748b) 90%,transparent);
  padding:.15rem .5rem;border-radius:6px;background:color-mix(in srgb,var(--fg-muted,#64748b) 8%,transparent);
  border:1px solid color-mix(in srgb,var(--fg-muted,#64748b) 20%,transparent);
}

/* Cuerpo */
.adm-dl-body{
  position:relative;z-index:2;
  padding:1.25rem 1.5rem 1rem;
  overflow-y-auto;max-height:calc(88vh - 140px);
  flex:1;
}

/* Tarjetas de información */
.adm-dl-card{
  position:relative;z-index:2;
  display:flex;flex-direction:column;gap:.75rem;
  padding:1rem 1.25rem;border-radius:14px;
  border:1px solid color-mix(in srgb,var(--border,rgba(120,120,140,.35)) 50%,transparent);
  background:color-mix(in srgb,var(--color-surface-2,#fff) 55%,transparent);
  transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease;
}
.adm-dl-card:hover{
  transform:translateY(-1px);
  border-color:color-mix(in srgb,var(--color-brand-500,#6366f1) 35%,transparent);
  box-shadow:0 10px 24px -8px rgba(15,23,42,.12);
}
.adm-dl-card.accent{border-left:3px solid var(--color-brand-500,#6366f1);}

.adm-dl-card-head{
  display:flex;align-items:center;gap:.6rem;
}
.adm-dl-card-icon{
  width:26px;height:26px;border-radius:8px;
  display:grid;place-items:center;
  background:color-mix(in srgb,var(--color-brand-500,#6366f1) 12%,transparent);
  color:var(--color-brand-500,#6366f1);
  font-size:.85rem;
}
.adm-dl-card-label{
  font-size:.72rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;
  color:color-mix(in srgb,var(--fg-muted,#64748b) 85%,transparent);
}

.adm-dl-card-body{
  display:flex;flex-direction:column;gap:.35rem;
}

.adm-dl-value{
  font-size:.88rem;color:var(--ink,#0f172a);font-weight:600;line-height:1.5;
  overflow-wrap:break-word;word-break:break-word;
}
.adm-dl-value.muted{color:color-mix(in srgb,var(--fg,#334155) 75%,transparent);font-weight:500;}
.adm-dl-value small{
  font-size:.78rem;font-weight:500;color:color-mix(in srgb,var(--fg-muted,#64748b) 70%,transparent);display:block;margin-top:.15rem;
}

.adm-dl-avatar{
  width:32px;height:32px;border-radius:10px;
  display:grid;place-items:center;
  background:color-mix(in srgb,var(--color-brand-500,#6366f1) 15%,transparent);
  color:var(--color-brand-500,#6366f1);
  font-weight:800;font-size:.85rem;letter-spacing:-.02em;
  border:1px solid color-mix(in srgb,var(--color-brand-500,#6366f1) 30%,transparent);
  flex-shrink:0;
}

/* Resumen con acento lateral */
.adm-dl-summary-text{
  font-size:.9rem;color:var(--ink,#0f172a);line-height:1.6;
  background:color-mix(in srgb,var(--color-brand-500,#6366f1) 6%,transparent);
  padding:.75rem 1rem;border-radius:10px;
  border:1px solid color-mix(in srgb,var(--color-brand-500,#6366f1) 20%,transparent);
  overflow-wrap:break-word;word-break:break-word;
}

/* JSON viewer */
.adm-dl-json-wrap{
  position:relative;border-radius:10px;border:1px solid color-mix(in srgb,var(--border,rgba(120,120,140,.35)) 50%,transparent);
  background:color-mix(in srgb,var(--color-surface-2,#fff) 45%,transparent);overflow:hidden;
}
.adm-dl-json{
  font-family:var(--font-mono);font-size:.72rem;line-height:1.55;color:var(--fg,#334155);
  overflow:auto;max-height:34vh;padding:1rem;
}
.adm-dl-json .key{color:var(--color-brand-500,#6366f1);font-weight:600;}
.adm-dl-json .str{color:color-mix(in srgb,var(--color-success,#22c55e) 85%,transparent);}
.adm-dl-json .num{color:color-mix(in srgb,var(--color-amber,#f59e0b) 85%,transparent);}
.adm-dl-json .bool{color:color-mix(in srgb,var(--color-rose,#f43f5e) 85%,transparent);}
.adm-dl-json .null{color:color-mix(in srgb,var(--fg-muted,#64748b) 70%,transparent);}
.adm-dl-json .punct{color:color-mix(in srgb,var(--fg-muted,#64748b) 50%,transparent);}

/* Botones */
.adm-dl-btn-close{
  width:36px;height:36px;border-radius:10px;
  display:grid;place-items:center;
  background:color-mix(in srgb,var(--fg-muted,#64748b) 10%,transparent);
  color:var(--fg,#334155);
  border:1px solid color-mix(in srgb,var(--border,rgba(120,120,140,.35)) 40%,transparent);
  transition:transform .15s ease,background .15s ease,border-color .15s ease;
}
.adm-dl-btn-close:hover{background:color-mix(in srgb,var(--fg-muted,#64748b) 20%,transparent);border-color:color-mix(in srgb,var(--border,rgba(120,120,140,.35)) 70%,transparent);transform:scale(.96)}

.adm-dl-btn-primary{
  display:inline-flex;align-items:center;justify-content:center;gap:.55rem;
  padding:.75rem 1.5rem;border-radius:12px;
  background:var(--color-brand-500,#6366f1);color:#fff;
  font-size:.85rem;font-weight:700;letter-spacing:-.01em;
  border:none;box-shadow:0 10px 20px -6px color-mix(in srgb,var(--color-brand-500,#6366f1) 45%,transparent);
  transition:transform .15s ease,box-shadow .15s ease,filter .15s ease;
}
.adm-dl-btn-primary:hover{transform:translateY(-1px);filter:brightness(1.08);box-shadow:0 14px 26px -8px color-mix(in srgb,var(--color-brand-500,#6366f1) 55%,transparent)}
.adm-dl-btn-primary:active{transform:scale(.98)}

.adm-dl-btn-copy{
  display:inline-flex;align-items:center;gap:.55rem;
  padding:.6rem 1rem;border-radius:10px;
  border:1px solid color-mix(in srgb,var(--border,rgba(120,120,140,.35)) 50%,transparent);
  background:color-mix(in srgb,var(--color-surface-2,#fff) 60%,transparent);
  color:var(--fg,#334155);font-size:.8rem;font-weight:600;
  transition:all .15s ease;
}
.adm-dl-btn-copy:hover{border-color:color-mix(in srgb,var(--color-brand-500,#6366f1) 50%,transparent);background:color-mix(in srgb,var(--color-brand-500,#6366f1) 8%,transparent);color:var(--color-brand-600,#4f46e5)}

/* Footer */
.adm-dl-footer{
  position:relative;z-index:2;
  display:flex;align-items:center;justify-content:flex-end;gap:.75rem;
  padding:1rem 1.5rem 1.25rem;
  border-top:1px solid color-mix(in srgb,var(--border,rgba(120,120,140,.35)) 40%,transparent);
  background:color-mix(in srgb,var(--color-surface-2,#fff) 40%,transparent);
  backdrop-filter:blur(20px);
  -webkit-backdrop-filter:blur(20px);
}

/* Barra de scroll sutil */
.adm-dl-body::-webkit-scrollbar{width:6px}
.adm-dl-body::-webkit-scrollbar-track{background:transparent}
.adm-dl-body::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg-muted,#64748b) 25%,transparent);border-radius:3px}
.adm-dl-body::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--fg-muted,#64748b) 45%,transparent)}

@media (prefers-reduced-motion:reduce){
  .adm-dl-backdrop,.adm-dl-panel,.adm-dl-btn-close,.adm-dl-btn-primary,.adm-dl-btn-copy,.adm-dl-card{animation:none!important;transition:none!important}
  .adm-dl-panel::before{animation:none!important;opacity:0!important}
}
`;

function escHtml(unsafe){
  return String(unsafe??'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* Serializa un objeto/valor a HTML con clases de color para el JSON viewer */
function renderJson(value, indent=0){
  const pad = '  '.repeat(indent);
  const pad1 = '  '.repeat(indent+1);
  if (value === null) return `<span class="null">null</span>`;
  if (value === undefined) return `<span class="null">undefined</span>`;
  if (typeof value === 'boolean') return `<span class="bool">${value}</span>`;
  if (typeof value === 'number') return `<span class="num">${value}</span>`;
  if (typeof value === 'string') return `<span class="str">"${escHtml(value)}"</span>`;
  if (Array.isArray(value)){
    if (value.length === 0) return `<span class="punct">[</span><span class="punct">]</span>`;
    const items = value.map(v => `${pad1}${renderJson(v, indent+1)}`).join(`<span class="punct">,</span><br>`);
    return `<span class="punct">[</span><br>${items}<br>${pad}<span class="punct">]</span>`;
  }
  if (typeof value === 'object'){
    const keys = Object.keys(value);
    if (keys.length === 0) return `<span class="punct">{</span><span class="punct">}</span>`;
    const pairs = keys.map(k => {
      const rendered = renderJson(value[k], indent+1);
      return `${pad1}<span class="key">"${escHtml(k)}"</span><span class="punct">:</span> ${rendered}`;
    }).join(`<span class="punct">,</span><br>`);
    return `<span class="punct">{</span><br>${pairs}<br>${pad}<span class="punct">}</span>`;
  }
  return `<span class="null">${escHtml(String(value))}</span>`;
}

/* Modal de inspección del detalle técnico (JSON completo) de una entrada de bitácora. Diseño premium. */
function AuditDetailModal({ log, onClose, rt }) {
  const { summary, raw } = formatDetail(log || { details: {}, action: "", entityType: "", entityId: "" }, rt);
  const formatted = formatAction(log?.action || "", rt);
  const actor = formatActor(log || {}, rt);
  const ipLabel = formatIP(log?.ip || "", rt);
  const dateStr = log?.createdAt ? new Date(log.createdAt).toLocaleString() : "-";

  const toneColors = {
    green: "var(--color-success,#22c55e)",
    amber: "var(--color-warning,#f59e0b)",
    rose: "var(--color-danger,#ef4444)",
    brand: "var(--color-brand-500,#6366f1)",
    muted: "var(--fg-muted,#64748b)",
  };

  useEffect(() => {
    // Bloquear scroll del body mientras el modal está abierto
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  if (!log) return null;

  const copyJson = () => {
    if (!raw) return;
    navigator.clipboard.writeText(raw);
    toast.success(rt("auditJsonCopied"));
  };

  const initials = (actor.primary || "?")
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return createPortal(
    <>
      <style>{DETAIL_MODAL_CSS}</style>
      <div
        className="adm-dl-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={rt("auditDialogLabel")}
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <div className="adm-dl-panel">
          <div className="adm-dl-header">
            <div className="adm-dl-top">
              <div className="adm-dl-left">
                <span
                  className="adm-dl-badge"
                  style={{ color: toneColors[formatted.tone] ?? toneColors.muted, borderColor: "currentColor" }}
                >
                  {formatted.label}
                </span>
                <span className="adm-dl-date">{dateStr}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={rt("auditCloseDetail")}
                className="adm-dl-btn-close"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="adm-dl-title-row">
              <div className={`adm-dl-title-icon ${formatted.tone === "muted" ? "muted" : ""}`} aria-hidden="true">
                {(ACTION_ICONS[formatted.icon] ?? <ScrollText className="h-4 w-4" aria-hidden="true" />)}
              </div>
              <div>
                <div className="adm-dl-title">{formatted.label}</div>
                <div className="adm-dl-code" title={log.action}>{log.action || "-"}</div>
              </div>
            </div>
          </div>

          <div className="adm-dl-body">
            {/* Actor */}
            <div className="adm-dl-card">
              <div className="adm-dl-card-head">
                <div className="adm-dl-card-icon"><UserRound className="h-4 w-4" aria-hidden="true" /></div>
                <span className="adm-dl-card-label">{rt("auditActor")}</span>
              </div>
              <div className="adm-dl-card-body" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                <div className="adm-dl-avatar">{initials}</div>
                <div>
                  <div className="adm-dl-value">{actor.primary || rt("auditUnknownActor")}</div>
                  {actor.secondary && <div className="adm-dl-value muted">{actor.secondary}</div>}
                  {actor.entity && <div className="adm-dl-value muted"><small>{actor.entity}</small></div>}
                </div>
              </div>
            </div>

            {/* IP */}
            <div className="adm-dl-card">
              <div className="adm-dl-card-head">
                <div className="adm-dl-card-icon"><Globe className="h-4 w-4" aria-hidden="true" /></div>
                <span className="adm-dl-card-label">{rt("auditIpLabel")}</span>
              </div>
              <div className="adm-dl-card-body">
                <div className="adm-dl-value">{ipLabel || rt("auditIpNotRegistered")}</div>
              </div>
            </div>

            {/* Resumen */}
            <div className="adm-dl-card accent">
              <div className="adm-dl-card-head">
                <div className="adm-dl-card-icon"><ScrollText className="h-4 w-4" aria-hidden="true" /></div>
                <span className="adm-dl-card-label">{rt("auditSummary")}</span>
              </div>
              <div className="adm-dl-card-body">
                <div className="adm-dl-summary-text">{summary}</div>
              </div>
            </div>

            {/* Datos técnicos */}
            {raw && (
              <div className="adm-dl-card">
                <div className="adm-dl-card-head" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <span className="adm-dl-card-label">{rt("auditTechnicalData")}</span>
                  <button type="button" onClick={copyJson} className="adm-dl-btn-copy" title={rt("auditCopyJson")}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                    </svg>
                    {rt("auditCopyJson")}
                  </button>
                </div>
                <div className="adm-dl-json-wrap">
                  <pre className="adm-dl-json" dangerouslySetInnerHTML={{ __html: renderJson(JSON.parse(raw)) }} />
                </div>
              </div>
            )}
          </div>

          <div className="adm-dl-footer">
            <button type="button" onClick={onClose} className="adm-dl-btn-primary">
              {rt("auditClose")}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}

/* ───────────────────────── Botones de acción de la bitácora ─────────────────────────
   Dos cápsulas con la misma anatomía (chip de icono + etiqueta con subtítulo) para
   que se lean como pareja, con carácter propio:
   · Reconectar → borde de luz orbital, punto «en vivo» pulsante y destello.
   · Purga      → velo de peligro que entra de izquierda a derecha, chip que se
                  invierte a sólido y papelera que levanta la tapa.
   El efecto vive en CSS propio (abajo) y no en utilidades de Tailwind: así no
   depende de qué tokens/alfas tenga el tema. El color sale de --accent, que cada
   botón toma de tus variables (--color-brand-500 / --color-danger) con fallback. */
const AUDIT_BTN_CSS = `
@property --aud-angle{syntax:"<angle>";inherits:false;initial-value:0deg}
@keyframes aud-orbit{to{--aud-angle:360deg}}
@keyframes aud-ping{0%{transform:scale(1);opacity:.6}80%,100%{transform:scale(2.8);opacity:0}}
@keyframes aud-spin{to{transform:rotate(360deg)}}
@keyframes aud-bar{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}

/* El color de acento vive en el envoltorio para que lo compartan el aura
   (detrás) y el botón (dentro). */
.aud-wrap{--accent:var(--color-brand-500,#6366f1)}
.aud-wrap.aud-danger{--accent:var(--color-danger,#ef4444)}

/* Aura de luz: div absoluto con blur-xl que se revela al hover/foco del
   envoltorio. Se apaga por completo cuando el botón está deshabilitado. */
.aud-aura{background:color-mix(in srgb,var(--accent) 40%,transparent)}
.aud-wrap:has(.aud-btn:disabled) .aud-aura{opacity:0!important}

/* Superficie de vidrio (bg-surface-2/70 + backdrop-blur-md + border transparent
   vienen por clases de Tailwind). El borde visible lo pintan ::before/::after,
   que cubren el área del borde con inset:-1px. El recorte (overflow) vive en
   .aud-clip, no en el botón, para no cortar esos pseudo-elementos. */
.aud-btn{
  --aud-edge:color-mix(in srgb,var(--accent) 34%,var(--border,rgba(120,120,140,.35)));
  position:relative;isolation:isolate;cursor:pointer;
  -webkit-tap-highlight-color:transparent;
  box-shadow:0 1px 2px rgba(15,23,42,.08),inset 0 1px 0 rgba(255,255,255,.4);
  transition:transform .15s ease-out,box-shadow .15s ease-out,opacity .15s ease-out;
}
.aud-clip{position:absolute;inset:0;z-index:0;overflow:hidden;border-radius:inherit;pointer-events:none}

/* Borde de 1px: uno estático y otro orbital que aparece al hover/foco/ocupado */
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
  box-shadow:0 12px 28px -12px color-mix(in srgb,var(--accent) 65%,transparent),0 1px 2px rgba(15,23,42,.08),inset 0 1px 0 rgba(255,255,255,.4);
}
.aud-btn:not(:disabled):active{transform:scale(.97)}

/* Foco: anillo (ring-2, 30 % de opacidad) con ring-offset-1, sin outline */
.aud-btn:focus-visible{
  outline:none;
  box-shadow:0 0 0 1px var(--color-surface,#fff),0 0 0 3px color-mix(in srgb,var(--accent) 30%,transparent),0 1px 2px rgba(15,23,42,.08),inset 0 1px 0 rgba(255,255,255,.4);
}

/* Deshabilitado: opacity-60, cursor-not-allowed, sin sombra ni aura.
   «Ocupado» (aria-busy) también está deshabilitado pero muestra cursor de espera. */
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

/* Microanimaciones de iconos: refresh gira 90° y escala 110 %; papelera escala 110 %; escala pura (sin rotar) para otros iconos */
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

/* Envoltorio común: «relative group» + aura de luz (blur-xl) detrás del botón. */
function AudGlow({ danger = false, children }) {
  return (
    <div className={cn("aud-wrap group relative inline-flex", danger && "aud-danger")}>
      <span
        className="aud-aura pointer-events-none absolute -inset-1 rounded-[18px] opacity-0 blur-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
        aria-hidden="true"
      />
      {children}
    </div>
  );
}

const AUD_BTN_BASE =
  "aud-btn inline-flex h-10 items-center gap-2.5 rounded-[14px] border border-transparent bg-surface-2/70 backdrop-blur-md pl-1 pr-1 text-left sm:pr-4";

function ReconnectButton({ onReconnect, rt }) {
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleClick = () => {
    if (busy) return;
    toast.info(rt("auditReconnectToast"));
    onReconnect();
    // reconnect() no devuelve promesa: el estado «conectando» es solo feedback visual.
    setBusy(true);
    timer.current = setTimeout(() => setBusy(false), 1600);
  };

  return (
    <AudGlow>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-busy={busy}
        aria-label={rt("auditReconnectTitle")}
        title={rt("auditReconnectTitle")}
        className={AUD_BTN_BASE}
      >
        <span className="aud-clip" aria-hidden="true">
          <span className="aud-sheen" />
        </span>
        <span className="aud-chip">
          <RefreshCw className="aud-rot h-4 w-4" aria-hidden="true" />
          <span className="aud-live" aria-hidden="true" />
        </span>
        <span className="aud-text hidden flex-col items-start leading-none sm:flex">
          <span className="aud-label whitespace-nowrap text-xs font-semibold text-ink">{rt("auditReconnect")}</span>
          <span className="mt-1 whitespace-nowrap text-[10px] font-medium text-ink-muted">
            {busy ? rt("auditConnecting") : rt("auditRealtime")}
          </span>
        </span>
      </button>
    </AudGlow>
  );
}

/* Papelera propia (misma geometría que Trash2 de lucide) partida en tapa y cuerpo
   para levantar la tapa al hover; el conjunto escala 110 %. */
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

function PurgeButton({ purging, onPurge, label, rt }) {
  return (
    <AudGlow danger>
      <button
        type="button"
        onClick={onPurge}
        disabled={purging}
        aria-busy={purging}
        aria-label={label}
        title={rt("auditPurgeTitle")}
        className={cn(AUD_BTN_BASE, "aud-danger")}
      >
        <span className="aud-clip" aria-hidden="true">
          <span className="aud-wash" />
          {purging && <span className="aud-bar" />}
        </span>
        <span className="aud-chip">
          {purging ? (
            <svg className="aud-spin h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
          ) : (
            <TrashLidIcon className="h-4 w-4" />
          )}
        </span>
        <span className="aud-text hidden flex-col items-start leading-none sm:flex">
          <span className="aud-label whitespace-nowrap text-xs font-semibold text-ink">{label}</span>
          <span className="mt-1 whitespace-nowrap text-[10px] font-medium text-ink-muted">
            {purging ? rt("auditPurging") : rt("auditLast30Days")}
          </span>
        </span>
      </button>
    </AudGlow>
  );
}

export default function Audit() {
  const rt = useRoleT();
  const [logs, setLogs] = useState([]);
  const [group, setGroup] = useState("");
  const [loading, setLoading] = useState(true);
  const [density, setDensity] = useState("a");
  const [sortBy, setSortBy] = useState("recent");
  const [query, setQuery] = useState("");
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [detailLog, setDetailLog] = useState(null);

  const [allLogs, setAllLogs] = useState([]);

  // Estados para retención de bitácora y purga manual
  const [auditRetentionStatus, setAuditRetentionStatus] = useState(null);
  const [purging, setPurging] = useState(false);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);

  // Cargar estado de retención al montar
  useEffect(() => {
    const loadRetentionStatus = async () => {
      try {
        const data = await adminApi.auditRetention();
        setAuditRetentionStatus(data);
        // Mostrar modal de resumen periódico si ya se ejecutó una purga
        if (data?.lastRun && data.lastRunCount > 0) {
          setSummaryModalOpen(true);
        }
      } catch (err) {
        console.error("[Audit] Error cargando retención:", err);
      }
    };
    loadRetentionStatus();
  }, []);

  // Purga manual
  const handleManualPurge = async () => {
    setPurging(true);
    try {
      const result = await adminApi.auditRetentionPurge();
      setAuditRetentionStatus(result);
      // Recargar logs después de purga
      const d = await adminApi.audit({ action: group ? `${group}.` : "", limit: 200 });
      setAllLogs(d.logs);
      const userLogs = d.logs.filter((l) => !isSystemAction(l.action));
      setLogs(userLogs);
    } catch (err) {
      notifyError(err);
    } finally {
      setPurging(false);
    }
  };

  // SSE en tiempo real para auditoría: al recibir un nuevo log, lo insertamos
  // al principio si coincide con el grupo actual (o no hay grupo) y no es acción de sistema.
  const handleAuditCreated = useCallback((newLog) => {
    if (isSystemAction(newLog.action)) return;
    if (group && !String(newLog.action).startsWith(`${group}.`)) return;

    setLogs((prev) => {
      // Evitar duplicados por _id
      if (prev.some((l) => l._id === newLog._id)) return prev;
      return [newLog, ...prev].slice(0, 200);
    });
    setAllLogs((prev) => {
      if (prev.some((l) => l._id === newLog._id)) return prev;
      return [newLog, ...prev].slice(0, 200);
    });
  }, [group]);

  useRealtimeAudit({
    enabled: true,
    filterSystemActions: true,
    onAuditCreated: handleAuditCreated,
  });

  /* El grupo decide el alcance de la consulta (va al servidor, con
     prefijo): recorta el conjunto en el origen en vez de traer 200
     registros para descartar 190 en el navegador. Las acciones de
     sistema (auth.*) se excluyen de la vista principal para que la
     tabla muestre solo lo que el usuario hace. */
  const load = () => {
    setLoading(true);
    adminApi
      .audit({ action: group ? `${group}.` : "", limit: 200 })
      .then((d) => {
        setAllLogs(d.logs);
        const userLogs = d.logs.filter((l) => !isSystemAction(l.action));
        setLogs(userLogs);
      })
      .catch((e) => notifyError(e))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group]);

  useSpotlightHotkey(spotlightOpen, setSpotlightOpen);

  const stats = useMemo(() => {
    const logins = allLogs.filter((l) => String(l.action).startsWith("auth.local.login")).length;
    const failures = allLogs.filter(
      (l) => String(l.action).includes("fail") || String(l.action).includes("denied")
    ).length;
    return { logins, failures };
  }, [allLogs]);

  // El orden por defecto es el del servidor (más recientes primero); el
  // resto son órdenes locales sobre el conjunto ya filtrado por grupo.
  const sortedLogs = useMemo(() => {
    const list = [...logs];
    if (sortBy === "actor") list.sort((a, b) => String(a.actorName || "").localeCompare(String(b.actorName || ""), "es"));
    else if (sortBy === "action") list.sort((a, b) => String(a.action || "").localeCompare(String(b.action || ""), "es"));
    return list;
  }, [logs, sortBy]);

  const groupDef = GROUP_DEF.find((g) => g.key === group);
  const groupLabel = groupDef ? rt(groupDef.labelKey) : null;

  const closeSpotlight = () => {
    setSpotlightOpen(false);
    requestAnimationFrame(() => document.getElementById(TRIGGER_ID)?.focus());
  };

  // Resultados del overlay: acción, actor, fecha e IP, en el mismo orden
  // que la lista. Al elegir uno se cierra y se hace scroll hasta su fila
  // (ancla `log-<id>` en AuditRow).
  const spotlightResults = sortedLogs.map((l, i) => {
    const formatted = formatAction(l.action, rt);
    const actor = formatActor(l, rt);
    const Icon = ACTION_ICONS[formatted.icon] || ACTION_ICONS.ScrollText;
    return {
      icon: <Icon />,
      label: `${formatted.verb} ${formatted.object}`,
      description: [actor.primary, actor.secondary, fmtDate(l.createdAt), formatIP(l.ip, rt)]
        .filter(Boolean)
        .join(" · ") || "-",
      link: `#log-${l._id ?? i}`,
      keywords: [
        l._id,
        l.action,
        actor.primary,
        actor.secondary,
        l.actorEmail,
        l.actorRole,
        formatIP(l.ip, rt),
        formatDetail(l, rt).summary,
        l.createdAt,
      ]
        .filter((v) => v !== undefined && v !== null && v !== "")
        .map(String),
    };
  });

  // La consulta del overlay filtra la tabla en vivo con su misma regla:
  // al escribir solo quedan las coincidencias, y al elegir una se cierra
  // el overlay con el filtro fijado (el chip lo muestra y lo quita).
  const activeQuery = query.trim();
  const filteredLogs = applySpotlightQuery(sortedLogs, spotlightResults, query, (l) => `#log-${l._id}`);

  // Acciones rápidas del overlay: fijan el filtro de grupo y cierran.
  const spotlightShortcuts = [
    { label: rt("auditGroupAll"), icon: <LayoutGrid />, onClick: () => { setGroup(""); closeSpotlight(); } },
    { label: rt("auditGroupAccounts"), icon: <UsersIcon />, onClick: () => { setGroup("user"); closeSpotlight(); } },
    { label: rt("auditGroupEntities"), icon: <Building2 />, onClick: () => { setGroup("entity"); closeSpotlight(); } },
    { label: rt("auditGroupAccessUrls"), icon: <Link2 />, onClick: () => { setGroup("access_url"); closeSpotlight(); } },
  ];

  const SORTS = [
    { id: "recent", label: rt("auditSortRecent") },
    { id: "actor", label: rt("auditSortActor") },
    { id: "action", label: rt("auditSortAction") },
  ];

  const { reconnect } = useRealtimeAudit({
    enabled: true,
    filterSystemActions: true,
    onAuditCreated: handleAuditCreated,
  });

  return (
    <div className="animate-page-enter relative mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <AdminHeader
          eyebrow={rt("audit")}
          title={rt("auditPageTitle")}
          description={rt("auditPageDescription")}
        />

        <section className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3" aria-label={rt("auditSummaryLabel")}>
          <StatTile icon={ScrollText} label={rt("auditRecords")} value={logs.length} tone="accent" />
          <StatTile icon={LogIn} label={rt("auditLocalAccess")} value={stats.logins} tone="success" />
          <StatTile
            icon={ShieldAlert}
            label={rt("auditFailures")}
            value={stats.failures}
            tone={stats.failures ? "warning" : "success"}
          />
        </section>

        <div className="relative z-30 mt-6">
          <AdminPanel className="p-5 sm:p-6">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,auto)] lg:items-end">
              <div className="flex items-center gap-2">
              <SpotlightTrigger
                id={TRIGGER_ID}
                label={rt("auditSearch")}
                placeholder={activeQuery || rt("auditSearchPlaceholder")}
                ariaLabel={rt("auditSearchAria")}
                onClick={() => setSpotlightOpen(true)}
              />
              </div>
              <div className="flex items-end gap-3">
                <div>
                  <p className="adm-label">{rt("auditGroup")}</p>
                  <Segmented
                    ariaLabel={rt("auditGroupAria")}
                    value={group}
                    onChange={(v) => setGroup(group === v ? "" : v)}
                    options={[
                      { id: "", label: rt("auditGroupAll") },
                      ...GROUP_DEF.map((g) => ({
                        id: g.key,
                        label: rt(g.labelKey),
                        hint: g.hint,
                        icon: g.key === "user"
                            ? <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                            : g.key === "entity"
                              ? <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                              : <Link2 className="h-3.5 w-3.5" aria-hidden="true" />,
                      })),
                    ]}
                  />
                </div>
              </div>
            </div>
          </AdminPanel>
        </div>

        <SummaryBar icon={ScrollText} tickKey={`${filteredLogs.length}-${group}-${activeQuery}`}>
          {activeQuery
            ? rt("auditQueryMatches", filteredLogs.length, activeQuery)
            : groupLabel
              ? rt("auditGroupCount", logs.length, groupLabel)
              : rt("auditLogCount", logs.length)}
        </SummaryBar>

        <ListSection
          title={rt("auditListTitle")}
          countText={String(filteredLogs.length)}
          sorts={SORTS}
          sortBy={sortBy}
          onSort={setSortBy}
          density={density}
          onDensity={setDensity}
          actions={[
            <style key="audit-btn-css">{AUDIT_BTN_CSS}</style>,
            <ReconnectButton key="audit-reconnect" onReconnect={reconnect} rt={rt} />,
            <PurgeButton
              key="audit-purge"
              purging={purging}
              onPurge={handleManualPurge}
              label={rt("auditRetentionManualPurge")}
              rt={rt}
            />,
          ]}
          chips={[
            ...(activeQuery ? [{ key: "search", label: rt("auditSearchChip", activeQuery), onClear: () => setQuery("") }] : []),
            ...(groupLabel ? [{ key: "group", label: groupLabel, onClear: () => setGroup("") }] : []),
          ]}
          columns={[
            { icon: Terminal, label: rt("auditColumnAction") },
            { icon: UserRound, label: rt("auditColumnActor") },
            { icon: Globe, label: rt("auditColumnIp") },
            { icon: Files, label: rt("auditColumnDetail") },
          ]}
          colsClass={AUDIT_COLS}
          rows={filteredLogs}
          renderRow={(l, i, d) => (
            <AuditRow key={l._id ?? i} log={l} index={i} density={d} onOpenDetail={setDetailLog} rt={rt} />
          )}
          empty={{
            icon: ScrollText,
            title: loading ? rt("auditLoading") : rt("noResults"),
            hint: activeQuery ? rt("auditSearchEmptyHint") : rt("auditGroupEmptyHint"),
          }}
        />

      {/* Overlay AppleSpotlight: buscador tipo Spotlight (⌘K / Ctrl K) con
          resultados locales sobre la bitácora y los grupos como acciones
          rápidas. Lo escrito filtra la tabla en vivo; al elegir uno se
          cierra con el filtro fijado y se hace scroll a su fila. */}
      <AppleSpotlight
        isOpen={spotlightOpen}
        handleClose={closeSpotlight}
        shortcuts={spotlightShortcuts}
        results={spotlightResults}
        value={query}
        onQueryChange={setQuery}
        placeholder={rt("auditSpotlightPlaceholder")}
        ariaLabel={rt("auditSearchAria")}
        emptyText={rt("auditSpotlightEmpty")}
        emptySubText={rt("auditSpotlightEmptyHint")}
        onSelect={(item) => {
          closeSpotlight();
          document
            .getElementById((item.link || "").replace(/^#/, ""))
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />

      {detailLog && (
        <AuditDetailModal log={detailLog} rt={rt} onClose={() => setDetailLog(null)} />
      )}

      {/* Modal de resumen periódico de auto-purga (cada 60 días) */}
      {summaryModalOpen && auditRetentionStatus && (
        <StatusModal
          open={summaryModalOpen}
          onClose={() => setSummaryModalOpen(false)}
          tone="info"
          title={rt("auditRetentionSummaryTitle")}
          description={
            <>
              {rt("auditRetentionSummaryBody", {
                lastRunDate: auditRetentionStatus.lastRun ? new Date(auditRetentionStatus.lastRun).toLocaleDateString() : rt("auditRetentionNeverRun"),
                deletedCount: auditRetentionStatus.lastRunCount,
                windowDays: auditRetentionStatus.windowDays,
                frequencyDays: auditRetentionStatus.frequencyDays,
                nextRunDate: auditRetentionStatus.nextRun ? new Date(auditRetentionStatus.nextRun).toLocaleDateString() : rt("auditRetentionNeverRun"),
              })}
            </>
          }
          size="md"
          headerPt="pt-10"
          actionText={rt("confirm")}
          onAction={() => setSummaryModalOpen(false)}
          orb={
            <span className="cr-orb cr-orb-lg text-white" style={{ "--cr-orb": "var(--color-info)" }} aria-hidden="true">
              <ScrollText className="h-7 w-7 drop-shadow-sm" strokeWidth={2.2} />
            </span>
          }
        />
      )}
    </div>
  );
}

/**
 * Fila-registro en las dos densidades del design sheet: la acción (verbo +
 * objeto legible) como cabecera con el ID y la fecha en su meta, actor
 * (nombre + rol), IP y detalle (oración humana sobre qué se hizo y a qué
 * cosa). Todo lo que no exista cae a "-".
 */
function AuditRow({ log, index, density, onOpenDetail, rt }) {
  const shortId = `#${String(log._id ?? index).slice(0, 6).toUpperCase()}`;
  const formatted = formatAction(log.action, rt);
  const actor = formatActor(log, rt);
  const ipLabel = formatIP(log.ip, rt);
  const { raw } = formatDetail(log, rt);

  const Icon = ACTION_ICONS[formatted.icon] || ACTION_ICONS.ScrollText;

  return (
    <RowShell id={`log-${log._id ?? index}`} index={index} density={density}>
      <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-3", AUDIT_COLS)}>
        <div className="min-w-0 basis-full lg:basis-auto">
          <div className="min-w-0">
            <Pill
              tone={formatted.tone}
              title={formatted.code || `${formatted.verb} ${formatted.object}`}
            >
              {Icon}
              <span className="adm-mono truncate">
                {formatted.verb} {formatted.object}
              </span>
            </Pill>
          </div>
          <MetaLine>
            <span className="adm-mono" aria-hidden="true">{shortId}</span>
            <MetaDot />
            <span>{fmtDate(log.createdAt)}</span>
          </MetaLine>
        </div>

        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{actor.primary}</p>
          {actor.secondary && (
            <p className="mt-0.5 truncate text-xs text-muted">{actor.secondary}</p>
          )}
        </div>

        <div className="min-w-0">
          <p className="adm-mono truncate text-sm text-muted">{ipLabel}</p>
        </div>

        <div className="min-w-0">
          {raw && (
            <AudGlow>
              <button
                type="button"
                onClick={() => onOpenDetail(log)}
                aria-label={rt("auditOpenDetail")}
                className={AUD_BTN_BASE}
              >
                <span className="aud-clip" aria-hidden="true">
                  <span className="aud-sheen" />
                </span>
                <span className="aud-chip">
                  <File className="aud-scale h-3 w-3 shrink-0" aria-hidden="true" />
                </span>
                <span className="aud-text hidden flex-col items-start leading-none sm:flex">
                  <span className="aud-label whitespace-nowrap text-xs font-semibold text-ink">
                    {rt("auditDetail")}
                  </span>
                </span>
              </button>
            </AudGlow>
          )}
        </div>
      </div>
    </RowShell>
  );
}

/* Mapeo de nombres de icono (string devuelto por formatAction) a componentes
   de lucide ya importados. Mantiene el color nunca como único indicador. */
const ACTION_ICONS = {
  LogOut: <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  UserPlus: <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  User: <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  UserX: <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  Users: <UsersIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  Building2: <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  Building: <Building className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  Link: <Link className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  RefreshCw: <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  ScrollText: <ScrollText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  FileText: <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  Settings: <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  Eye: <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  FolderPlus: <FolderPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  FolderMinus: <FolderMinus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
};
