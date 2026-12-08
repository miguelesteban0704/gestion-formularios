import { useEffect, useMemo, useRef, useState, useCallback } from "react";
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

/* Modal de inspección del detalle técnico (JSON completo) de una entrada de
   bitácora. Se abre al pulsar el botón «Detalle» de una fila. */
function AuditDetailModal({ log, onClose, rt }) {
  const { summary, raw } = formatDetail(log || { details: {}, action: "", entityType: "", entityId: "" }, rt);
  const formatted = formatAction(log?.action || "", rt);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!log) return null;

  const copyJson = () => {
    if (!raw) return;
    navigator.clipboard.writeText(raw);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={rt("auditDialogLabel")}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border)] bg-surface-2/70 backdrop-blur">
          <h3 className="text-sm font-semibold text-ink">{rt("auditDetailTitle")}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={rt("auditCloseDetail")}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink transition"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-surface-2 px-2.5 py-[3px] text-xs font-semibold text-ink-muted">
              {formatted.label}
            </span>
            <span
              className="adm-mono text-xs text-muted truncate max-w-[180px]"
              title={log.action}
            >
              {log.action || "-"}
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1">
              {rt("auditSummary")}
            </p>
            <p className="text-sm text-ink break-words">{summary}</p>
          </div>
          {raw && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1">
                {rt("auditTechnicalData")}
              </p>
              <div className="rounded-lg border border-[var(--border)] bg-surface-2 p-3 overflow-auto max-h-[30vh]">
                <pre className="adm-mono text-[11px] text-fg-muted select-text">
                  <code>{raw}</code>
                </pre>
              </div>
              <button
                type="button"
                onClick={copyJson}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-surface-2 px-3 py-2 text-xs font-semibold text-ink transition hover:bg-brand-500/10 hover:text-brand-600 dark:hover:bg-brand-400/10 dark:hover:text-brand-400"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                </svg>
                {rt("auditCopyJson")}
              </button>
            </div>
          )}
        </div>
        <div className="px-5 py-3 border-t border-[var(--border)] bg-surface-2/70 backdrop-blur flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-surface transition"
          >
            {rt("auditClose")}
          </button>
        </div>
      </div>
    </div>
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
