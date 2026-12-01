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
import "../../components/ui/crystal.css";

/* Los Prefijos agrupan la bitácora en lecturas de usuario y no son un adorno:
   "user." son cuentas, "entity." el catálogo de entidades, "access_url." los
   enlaces de acceso. Las acciones de sistema (auth.*) no se muestran en la
   vista principal para que la tabla sea legible de un vistazo. */
const GROUPS = [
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
   bitácora. Diseño premium centrado: superficie de cristal, borde de luz
   de marca, jerarquía clara y contenido fácil de interpretar. */
function AuditDetailModal({ log, onClose }) {
  const rt = useRoleT();
  const { summary, raw } = formatDetail(log || { details: {}, action: "", entityType: "", entityId: "" }, rt);
  const formatted = formatAction(log?.action || "", rt);
  const actor = formatActor(log, rt);
  const ipLabel = formatIP(log.ip, rt);
  const shortId = `#${String(log._id ?? "").slice(0, 8).toUpperCase()}`;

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
    toast.success(rt("auditJsonCopied"));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label={rt("auditDialogLabel")} onClick={(e) => e.target === e.currentTarget && onClose()}>
        {/* Fondo con resplandor suave de marca */}
        <div
          className="fixed inset-0 bg-black/45 backdrop-blur-md transition-opacity"
          onClick={onClose}
        />
      <div
        className="fixed inset-0 bg-[radial-gradient(60%_50%_at_50%_0%_color-mix(in_srgb,var(--color-brand-500)_8%_transparent,_transparent_60%))] opacity-0 transition-opacity duration-300 ease-out animate-[fade-in_300ms_ease-out]"
        style={{ animationDelay: "60ms" }}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-[slide-up_400ms_cubic-bezier(0.16,1,0.3,1)_both]">
        {/* Header premium con ícono de acción */}
        <div className="px-6 py-5 border-b border-[var(--border)] bg-surface-2/80 backdrop-blur flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-surface-2/60 border border-[var(--border)]/50">
              <div className={cn("h-5 w-5 shrink-0", formatted.tone === "danger" ? "text-danger" : formatted.tone === "warning" ? "text-warning" : formatted.tone === "success" ? "text-success" : "text-brand-600 dark:text-brand-400")}>
                {ACTION_ICONS[formatted.icon] || <ScrollText className="h-5 w-5" aria-hidden="true" />}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-ink leading-none">{rt("auditDetailTitle")}</h3>
              <p className="text-[10px] text-ink-muted leading-none">{formatted.label}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={rt("auditCloseDetail")}
            className="w-10 h-10 rounded-2xl bg-surface-2/60 border border-[var(--border)] flex items-center justify-center text-ink-muted hover:bg-surface hover:text-ink transition-all duration-200"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Ficha de identidad del registro */}
          <div className="rounded-2xl border border-[var(--border)] bg-surface-2/60 backdrop-blur-sm p-5">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-surface-2 px-2.5 py-[3px] text-xs font-semibold text-ink-muted">
                {shortId}
              </span>
              <span className="adm-mono text-xs text-muted truncate max-w-[220px]" title={log.action}>
                {log.action || "-"}
              </span>
              <span className="ml-auto text-[10px] font-semibold text-ink-muted uppercase tracking-wider">
                {fmtDate(log.createdAt)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {actor.primary && (
                <div className="rounded-lg border border-[var(--border)] bg-surface-2 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">{rt("auditActor")}</p>
                  <p className="text-sm font-medium text-ink">{actor.primary}</p>
                  {actor.secondary && (
                    <p className="mt-0.5 text-xs text-muted">{actor.secondary}</p>
                  )}
                </div>
              )}
              <div className="rounded-lg border border-[var(--border)] bg-surface-2 px-3 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">{rt("auditIpLabel")}</p>
                <p className="adm-mono text-sm text-muted">{ipLabel || "-"}</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-surface-2 px-3 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">{rt("auditType")}</p>
                <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-[3px] text-xs font-semibold ${
                  formatted.tone === "danger" ? "border-danger/20 bg-danger/5 text-danger dark:text-danger-400" :
                  formatted.tone === "warning" ? "border-warning/20 bg-warning/5 text-warning dark:text-warning-400" :
                  formatted.tone === "success" ? "border-success/20 bg-success/5 text-success dark:text-success-400" :
                  "border-brand-500/20 bg-brand-500/5 text-brand-600 dark:text-brand-400"
                }`}>
                  {rt(`auditTone${formatted.tone[0].toUpperCase()}${formatted.tone.slice(1)}`)}
                </span>
              </div>
            </div>
          </div>

          {/* Resumen */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-2">{rt("auditSummary")}</p>
            <div className="rounded-2xl border border-[var(--border)] bg-surface-2/60 backdrop-blur-sm p-4">
              <p className="text-sm text-ink break-words leading-relaxed">{summary}</p>
            </div>
          </div>

          {/* Datos técnicos JSON */}
          {raw && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">{rt("auditTechnicalData")}</p>
                <button
                  type="button"
                  onClick={copyJson}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-surface-2 px-3 py-2 text-xs font-semibold text-ink transition-all duration-200 hover:bg-brand-500/5 hover:text-brand-600 hover:border-brand-400/60 dark:hover:bg-brand-400/5 dark:hover:text-brand-400"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                  </svg>
                  {rt("auditCopyJson")}
                </button>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-surface-2/40 backdrop-blur-sm overflow-hidden">
                <pre className="adm-mono text-[10px] text-fg-muted select-text p-4 overflow-x-auto overflow-y-auto max-h-[40vh]">
                  <code>{raw}</code>
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Pie con botón cerrar */}
        <div className="px-6 py-4 border-t border-[var(--border)] bg-surface-2/80 backdrop-blur flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-surface-2 px-4 py-2.5 text-sm font-semibold text-ink transition-all duration-200 hover:bg-surface hover:text-ink"
          >
            {rt("auditClose")}
          </button>
        </div>
      </div>
    </div>
  );
}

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

function ReconnectButton({ onReconnect }) {
  const rt = useRoleT();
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
        aria-label={rt("auditReconnect")}
        title={rt("auditReconnect")}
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

function PurgeButton({ purging, onPurge, label }) {
  const rt = useRoleT();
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
      const actionPrefix = group ? group + "." : "";
      const d = await adminApi.audit({ action: actionPrefix, limit: 200 });
      setAllLogs(d.logs);
      const userLogs = d.logs.filter((l) => !isSystemAction(l.action));
      setLogs(userLogs);
    } catch (err) {
      notifyError(err, { title: rt("auditOperationFailed"), badge: rt("errorBadge") });
    } finally {
      setPurging(false);
    }
  };

  // SSE en tiempo real para auditoría: al recibir un nuevo log, lo insertamos
  // al principio si coincide con el grupo actual (o no hay grupo) y no es acción de sistema.
  const handleAuditCreated = useCallback((newLog) => {
    if (isSystemAction(newLog.action)) return;
    if (group && !String(newLog.action).startsWith(group + ".")) return;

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
      .audit({ action: group ? group + "." : "", limit: 200 })
      .then((d) => {
        setAllLogs(d.logs);
        const userLogs = d.logs.filter((l) => !isSystemAction(l.action));
        setLogs(userLogs);
      })
      .catch((e) => notifyError(e, { title: rt("auditOperationFailed"), badge: rt("errorBadge") }))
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

  const groupLabel = GROUPS.find((g) => g.key === group)
    ? rt(GROUPS.find((g) => g.key === group).labelKey)
    : null;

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
      label: formatted.label,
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
                      ...GROUPS.map((g) => ({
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
                <div className="flex items-center gap-2">
                  <ReconnectButton onReconnect={reconnect} />
                  <PurgeButton
                    purging={purging}
                    onPurge={handleManualPurge}
                    label={rt("auditRetentionManualPurge")}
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
          chips={[...(activeQuery ? [{ key: "search", label: rt("auditSearchChip", activeQuery), onClear: () => setQuery("") }] : []), ...(groupLabel ? [{ key: "group", label: groupLabel, onClear: () => setGroup("") }] : [])]}
          columns={[
            { icon: Terminal, label: rt("auditColumnAction") },
            { icon: UserRound, label: rt("auditColumnActor") },
            { icon: Globe, label: rt("auditColumnIp") },
            { icon: Files, label: rt("auditColumnDetail") },
          ]}
          colsClass={AUDIT_COLS}
          rows={filteredLogs}
          renderRow={(l, i, d) => (
            <AuditRow key={l._id ?? i} log={l} index={i} density={d} onOpenDetail={setDetailLog} />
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
          <AuditDetailModal log={detailLog} onClose={() => setDetailLog(null)} />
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
            actionText={rt("auditConfirm")}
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
function AuditRow({ log, index, density, onOpenDetail }) {
  const rt = useRoleT();
  const shortId = `#${String(log._id ?? index).slice(0, 6).toUpperCase()}`;
  const formatted = formatAction(log.action, rt);
  const actor = formatActor(log, rt);
  const ipLabel = formatIP(log.ip, rt);
  const { summary, raw } = formatDetail(log, rt);

  const Icon = ACTION_ICONS[formatted.icon] || ACTION_ICONS.ScrollText;

  return (
    <RowShell id={`log-${log._id ?? index}`} index={index} density={density}>
      <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-3", AUDIT_COLS)}>
        <div className="min-w-0 basis-full lg:basis-auto">
          <div className="min-w-0">
            <Pill
              tone={formatted.tone}
              title={formatted.code || formatted.label}
            >
              {Icon}
              <span className="adm-mono truncate">
                {formatted.label}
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

        <div className="min-w-0 flex flex-col sm:flex-row sm:items-end sm:gap-2">
          <p className="adm-mono truncate text-xs text-muted" title={raw || summary}>
            {summary}
          </p>
          {raw && (
            <button
              type="button"
              onClick={() => onOpenDetail(log)}
              aria-label={rt("auditOpenDetail")}
              className="shrink-0 rounded-lg border border-[var(--border)] bg-surface-2 px-2 py-1.5 text-[10px] font-semibold text-ink-muted transition hover:bg-brand-500/10 hover:text-brand-600 dark:hover:bg-brand-400/10 dark:hover:text-brand-400"
            >
              <File className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{rt("auditDetail")}</span>
            </button>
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
