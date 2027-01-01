import { useEffect, useId, useMemo, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Braces,
  Building2,
  Building,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Eye,
  File,
  Files,
  FileText,
  FolderMinus,
  FolderPlus,
  Globe,
  Hash,
  Link,
  Link2,
  LayoutGrid,
  LogIn,
  LogOut,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Settings,
  Target,
  User,
  UserPlus,
  UserRound,
  UserX,
  Users as UsersIcon,
  X,
  Zap,
} from "lucide-react";
import { adminApi } from "../../services/index.js";
import { useRoleT } from "../../lib/roleI18n.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { Pill } from "../../components/admin/AdminTable.jsx";
import { AppleSpotlight } from "../../components/ui/apple-spotlight";
import { cn } from "../../lib/utils.js";
import { toast } from "sonner";
import {
  formatAction,
  formatActor,
  formatIP,
  formatDetail,
  formatRole,
  getAuditChanges,
  getAuditTarget,
  isAuditCreation,
  isAuditModification,
  isSystemAction,
} from "../../lib/auditFormat.js";
import {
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
import PageHeader from "./PageHeader.jsx";
import { useRealtimeAudit } from "../../hooks/useRealtimeAudit.js";
import { StatusModal } from "../../components/ui/Modal.tsx";
import { BlackTip } from "../../components/ui/BlackTip.jsx";
import { useSearchParams } from "react-router-dom";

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
   Modal de detalle de auditoría — «Cristal tintado».
   ═════════════════════════════════════════════════════════════════════════════════════════════════ */
const DETAIL_MODAL_CSS = `
/* Tono de la acción (formatAction.tone): lo declara la raíz y lo heredan todas las piezas.
   --adt-tone tiñe luces y bordes; --adt-ink va en glifos y textos (AA en claro y oscuro). */
.adt-root{--adt-tone:var(--fg-muted);--adt-ink:var(--fg)}
.adt-root[data-tone="green"]{--adt-tone:var(--color-success);--adt-ink:var(--color-success-ink)}
.adt-root[data-tone="amber"]{--adt-tone:var(--color-warning);--adt-ink:var(--color-warning-ink)}
.adt-root[data-tone="rose"]{--adt-tone:var(--color-danger);--adt-ink:var(--color-danger-ink)}
.adt-root[data-tone="brand"]{--adt-tone:var(--color-brand-500);--adt-ink:var(--color-brand-700)}
.dark .adt-root[data-tone="brand"]{--adt-ink:var(--color-brand-300)}

.adt-root{position:fixed;inset:0;z-index:var(--z-modal,60);display:flex;overflow-y:auto;padding:1rem}

/* Velo propio (no en la raíz): así el cristal del panel no queda anidado en otro backdrop-filter. */
.adt-scrim{
  position:fixed;inset:0;
  background:radial-gradient(60% 50% at 50% 40%,color-mix(in srgb,var(--adt-tone) 14%,transparent),transparent 72%),var(--overlay-bg);
  backdrop-filter:blur(var(--overlay-blur,16px)) saturate(1.3);-webkit-backdrop-filter:blur(var(--overlay-blur,16px)) saturate(1.3);
  transition:opacity .18s ease;animation:adt-fade .26s var(--ease-premium) backwards;
}
.adt-root.is-leaving .adt-scrim{opacity:0}

/* ── Panel ───────────────────────────────────────────────────────────── */
.adt-panel{
  position:relative;z-index:1;isolation:isolate;overflow:hidden;
  display:flex;flex-direction:column;
  width:100%;max-width:46rem;max-height:calc(100vh - 2rem);max-height:calc(100dvh - 2rem);margin:auto;
  border-radius:28px;
  border:1px solid color-mix(in srgb,var(--adt-tone) 24%,var(--border));
  background:linear-gradient(180deg,color-mix(in srgb,var(--surface) 94%,transparent),color-mix(in srgb,var(--surface) 86%,transparent));
  backdrop-filter:blur(24px) saturate(1.6);-webkit-backdrop-filter:blur(24px) saturate(1.6);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb,#ffffff 70%,transparent),
    0 1px 2px color-mix(in srgb,var(--fg) 8%,transparent),
    0 32px 64px -28px color-mix(in srgb,var(--fg) 34%,transparent),
    0 0 80px -32px color-mix(in srgb,var(--adt-tone) 55%,transparent);
  animation:adt-in .44s var(--ease-premium) backwards;
}
.dark .adt-panel{
  background:linear-gradient(180deg,color-mix(in srgb,var(--surface) 90%,transparent),color-mix(in srgb,var(--surface) 80%,transparent));
  box-shadow:inset 0 1px 0 rgb(255 255 255 / .07),0 1px 2px rgb(0 0 0 / .4),0 36px 72px -28px rgb(0 0 0 / .75),0 0 80px -32px color-mix(in srgb,var(--adt-tone) 50%,transparent);
}
.adt-root.is-leaving .adt-panel{animation:adt-out .18s cubic-bezier(.4,0,1,1) forwards}

/* Luz del tono por la esquina del medallón + filo luminoso superior + grano. */
.adt-panel::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background:radial-gradient(36rem 15rem at 12% -4rem,color-mix(in srgb,var(--adt-tone) 26%,transparent),transparent 70%);
}
.dark .adt-panel::before{background:radial-gradient(36rem 15rem at 12% -4rem,color-mix(in srgb,var(--adt-tone) 36%,transparent),transparent 70%)}
.adt-panel::after{
  content:"";position:absolute;top:0;left:12%;right:12%;height:1px;z-index:3;pointer-events:none;
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--adt-tone) 70%,#ffffff),transparent);
}
.adt-grain{
  position:absolute;inset:0;z-index:-1;pointer-events:none;
  background-image:var(--card-grain-tile);background-size:120px 120px;
  opacity:var(--card-grain-alpha);mix-blend-mode:var(--card-grain-blend);
}

/* ── Cabecera ────────────────────────────────────────────────────────── */
.adt-head{position:relative;display:flex;align-items:center;gap:1.1rem;padding:1.5rem 4rem 1.25rem 1.5rem}
.adt-titles{min-width:0}
.adt-title{margin:0;font-size:1.3rem;line-height:1.2;font-weight:700;letter-spacing:-.025em;color:var(--fg);text-wrap:balance;overflow-wrap:anywhere}
.adt-meta{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .75rem;margin-top:.55rem}
.adt-code{
  font-family:var(--font-mono);font-size:.72rem;line-height:1.3;padding:.2rem .55rem;border-radius:8px;overflow-wrap:anywhere;
  color:var(--adt-ink);background:color-mix(in srgb,var(--adt-tone) 10%,transparent);border:1px solid color-mix(in srgb,var(--adt-tone) 30%,transparent);
}
.adt-when{font-size:.78rem;color:var(--fg-muted);font-variant-numeric:tabular-nums}

/* Medallón: el anillo se dibuja y el icono de la acción entra con rebote. */
.adt-medal{position:relative;isolation:isolate;display:grid;place-items:center;flex:none;width:4.25rem;height:4.25rem}
.adt-halo,.adt-disc{position:absolute;z-index:0;border-radius:50%}
.adt-halo{
  inset:-30%;background:radial-gradient(closest-side,color-mix(in srgb,var(--adt-tone) 42%,transparent),transparent);
  filter:blur(12px);opacity:.55;animation:adt-halo 1.6s ease-out .4s backwards;
}
.adt-disc{
  inset:5.5%;
  background:radial-gradient(120% 120% at 30% 8%,color-mix(in srgb,var(--adt-tone) 22%,transparent),color-mix(in srgb,var(--adt-tone) 6%,transparent) 70%),color-mix(in srgb,var(--adt-tone) 8%,var(--surface));
  box-shadow:inset 0 1px 0 color-mix(in srgb,#ffffff 55%,transparent),0 10px 24px -10px color-mix(in srgb,var(--adt-tone) 60%,transparent);
}
.adt-medal svg{position:absolute;inset:0;z-index:1;width:100%;height:100%;overflow:visible}
.adt-track{fill:none;stroke:color-mix(in srgb,var(--adt-tone) 18%,transparent);stroke-width:1.5}
.adt-ring{
  fill:none;stroke:var(--adt-tone);stroke-width:2;stroke-linecap:round;
  stroke-dasharray:1 2;stroke-dashoffset:1.2;transform:rotate(-90deg);transform-box:fill-box;transform-origin:center;
  filter:drop-shadow(0 0 5px color-mix(in srgb,var(--adt-tone) 70%,transparent));
  animation:adt-draw 720ms var(--ease-premium) 140ms forwards;
}
.adt-medal-icon{position:relative;z-index:2;display:grid;place-items:center;color:var(--adt-ink);animation:adt-pop 420ms var(--ease-spring) 520ms backwards}
.adt-medal-icon svg{position:static;width:1.5rem;height:1.5rem}

.adt-close{
  position:absolute;top:1rem;right:1rem;z-index:4;display:grid;place-items:center;width:2rem;height:2rem;border-radius:50%;
  color:color-mix(in srgb,var(--fg) 50%,transparent);
  transition:transform 280ms cubic-bezier(.22,1,.36,1),background-color .2s ease,color .2s ease;
}
.adt-close:hover{background:color-mix(in srgb,var(--adt-tone) 16%,transparent);color:var(--fg)}

/* ── Cuerpo: cuadrícula bento ────────────────────────────────────────── */
.adt-body{position:relative;flex:1;min-height:0;overflow-y:auto;padding:0 1.5rem 1.25rem;border-top:1px solid color-mix(in srgb,var(--adt-tone) 14%,var(--border));overscroll-behavior:contain}
.adt-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem;padding-top:1.1rem}
.adt-card{
  position:relative;min-width:0;padding:.95rem 1.05rem;border-radius:18px;
  border:1px solid color-mix(in srgb,var(--border) 85%,transparent);
  background:color-mix(in srgb,var(--surface) 58%,transparent);
  box-shadow:inset 0 1px 0 color-mix(in srgb,#ffffff 45%,transparent);
  animation:adt-card-in .42s var(--ease-premium) backwards;animation-delay:calc(140ms + var(--i,0) * 45ms);
}
.dark .adt-card{box-shadow:inset 0 1px 0 rgb(255 255 255 / .05)}
.adt-card--wide{grid-column:1/-1}
.adt-card--lead{
  border-color:color-mix(in srgb,var(--adt-tone) 26%,var(--border));
  background:linear-gradient(180deg,color-mix(in srgb,var(--adt-tone) 9%,transparent),color-mix(in srgb,var(--adt-tone) 3%,transparent)),color-mix(in srgb,var(--surface) 58%,transparent);
}

.adt-label{display:flex;align-items:center;gap:.5rem;margin:0 0 .65rem;font-size:.75rem;font-weight:600;color:var(--fg-muted)}
.adt-label-icon{display:grid;place-items:center;flex:none;width:1.5rem;height:1.5rem;border-radius:8px;color:var(--adt-ink);background:color-mix(in srgb,var(--adt-tone) 12%,transparent)}
.adt-label-icon svg{width:.85rem;height:.85rem}
.adt-label-end{margin-left:auto;display:inline-flex;align-items:center;gap:.4rem}

.adt-lead{margin:0;font-size:1rem;line-height:1.6;font-weight:500;color:var(--fg);text-wrap:pretty;overflow-wrap:anywhere}
.adt-val{margin:0;font-size:.9rem;line-height:1.4;font-weight:600;color:var(--fg);overflow-wrap:anywhere}
.adt-sub{margin:.15rem 0 0;font-size:.78rem;line-height:1.4;color:var(--fg-muted);overflow-wrap:anywhere}
.adt-mono{font-family:var(--font-mono);font-variant-numeric:tabular-nums}
.adt-row{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem}
.adt-row>*:first-child{min-width:0}
.adt-actor{display:flex;align-items:center;gap:.8rem}
.adt-avatar{
  flex:none;display:grid;place-items:center;width:2.5rem;height:2.5rem;border-radius:14px;font-size:.85rem;font-weight:800;letter-spacing:-.02em;
  color:var(--adt-ink);background:color-mix(in srgb,var(--adt-tone) 13%,transparent);border:1px solid color-mix(in srgb,var(--adt-tone) 30%,transparent);
}
.adt-sys{
  display:inline-block;margin-top:.45rem;padding:.12rem .55rem;border-radius:999px;font-size:.7rem;font-weight:600;
  color:var(--fg-muted);border:1px solid var(--border);background:color-mix(in srgb,var(--fg) 4%,transparent);
}

.adt-copy{
  display:grid;place-items:center;flex:none;width:1.75rem;height:1.75rem;border-radius:9px;
  color:var(--fg-muted);border:1px solid transparent;
  transition:transform 280ms cubic-bezier(.22,1,.36,1),background-color .2s ease,color .2s ease,border-color .2s ease;
}
.adt-copy svg{width:.9rem;height:.9rem}
.adt-copy:hover{color:var(--fg);background:color-mix(in srgb,var(--fg) 6%,transparent);border-color:var(--border)}
.adt-copy[data-done="true"]{color:var(--color-success-ink);background:color-mix(in srgb,var(--color-success) 12%,transparent);border-color:color-mix(in srgb,var(--color-success) 32%,transparent)}

/* Campos del detalle (clave / valor) */
.adt-kv{display:grid;margin:0}
.adt-kv-row{display:grid;grid-template-columns:minmax(6.5rem,11rem) minmax(0,1fr);gap:.2rem 1rem;padding:.55rem 0;border-top:1px solid color-mix(in srgb,var(--border) 75%,transparent)}
.adt-kv-row:first-child{border-top:0;padding-top:0}
.adt-kv dt{padding-top:.12rem;font-family:var(--font-mono);font-size:.72rem;color:var(--fg-muted);overflow-wrap:anywhere}
.adt-kv dd{margin:0;font-size:.85rem;line-height:1.5;color:var(--fg);overflow-wrap:anywhere}
.adt-nil{color:var(--fg-muted)}
.adt-bool{display:inline-flex;align-items:center;gap:.45rem;font-weight:600}
.adt-bool::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--color-success);box-shadow:0 0 6px color-mix(in srgb,var(--color-success) 70%,transparent)}
.adt-bool[data-v="false"]::before{background:var(--fg-muted);box-shadow:none}

/* Antes / después de una modificación: tabla real accesible con scroll horizontal */
.adt-diff{overflow-x:auto;border-radius:14px;border:1px solid color-mix(in srgb,var(--border) 85%,transparent)}
.adt-diff-table{width:100%;min-width:30rem;border-collapse:separate;border-spacing:0;font-size:.85rem;line-height:1.5;text-align:left}
.adt-diff-table thead th{padding:.6rem .8rem;font-size:.7rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--fg-muted);background:color-mix(in srgb,var(--fg) 4%,transparent);border-bottom:1px solid color-mix(in srgb,var(--border) 80%,transparent);text-align:left;white-space:nowrap}
.adt-diff-table thead th:first-child,.adt-diff-table tbody th{width:min(32%,13rem)}
.adt-diff-table tbody th,.adt-diff-table tbody td{padding:.6rem .8rem;vertical-align:top;text-align:left;overflow-wrap:anywhere}
.adt-diff-table tbody th{font-family:var(--font-mono);font-size:.72rem;font-weight:400;color:var(--fg-muted)}
.adt-diff-table tbody td{color:var(--fg)}
.adt-diff-table tbody tr+tr th,.adt-diff-table tbody tr+tr td{border-top:1px solid color-mix(in srgb,var(--border) 70%,transparent)}
.adt-diff-table tbody tr{transition:background-color .2s ease}
.adt-diff-table tbody tr:hover{background:color-mix(in srgb,var(--fg) 3%,transparent)}
.adt-diff-before{color:var(--fg-muted)}
.adt-diff-after{font-weight:600}
.adt-diff-empty{margin:0;padding:.85rem .95rem;border-radius:14px;border:1px dashed color-mix(in srgb,var(--border) 90%,transparent);font-size:.83rem;line-height:1.5;color:var(--fg-muted)}

/* JSON */
.adt-tabs{display:inline-flex;padding:3px;border-radius:12px;border:1px solid var(--border);background:color-mix(in srgb,var(--fg) 4%,transparent)}
.adt-tab{padding:.28rem .7rem;border-radius:9px;font-size:.74rem;font-weight:600;color:var(--fg-muted);transition:background-color .2s ease,color .2s ease,transform 280ms cubic-bezier(.22,1,.36,1)}
.adt-tab[aria-pressed="true"]{color:var(--fg);background:var(--surface);box-shadow:0 1px 2px color-mix(in srgb,var(--fg) 14%,transparent)}
.adt-jsonwrap{position:relative;overflow:hidden;border-radius:14px;border:1px solid var(--border);background:color-mix(in srgb,var(--fg) 3.5%,var(--surface))}
.dark .adt-jsonwrap{background:color-mix(in srgb,#000000 30%,var(--surface))}
.adt-json{margin:0;padding:.9rem 1rem;font-family:var(--font-mono);font-size:.74rem;line-height:1.6;color:var(--fg);white-space:pre-wrap;overflow-wrap:anywhere}
.adt-jsonwrap[data-collapsed="true"] .adt-json{max-height:11rem;overflow:hidden;-webkit-mask-image:linear-gradient(#000 60%,transparent);mask-image:linear-gradient(#000 60%,transparent)}
.adt-jsonwrap[data-collapsed="false"] .adt-json{max-height:min(24rem,45vh);overflow:auto}
.adt-json .key{color:var(--color-brand-700);font-weight:600}
.dark .adt-json .key{color:var(--color-brand-300)}
.adt-json .str{color:var(--color-success-ink)}
.adt-json .num{color:var(--color-warning-ink)}
.adt-json .bool{color:var(--color-danger-ink)}
.adt-json .null,.adt-json .punct{color:var(--fg-muted)}
.adt-more{display:flex;align-items:center;justify-content:center;gap:.4rem;width:100%;padding:.5rem;border-top:1px solid var(--border);font-size:.75rem;font-weight:600;color:var(--fg-muted);transition:color .2s ease,background-color .2s ease}
.adt-more:hover{color:var(--fg);background:color-mix(in srgb,var(--fg) 4%,transparent)}
.adt-more svg{width:.85rem;height:.85rem;transition:transform .3s var(--ease-spring)}
.adt-jsonwrap[data-collapsed="false"] .adt-more svg{transform:rotate(180deg)}

/* ── Pie ─────────────────────────────────────────────────────────────── */
.adt-foot{
  position:relative;display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.9rem 1.5rem 1.1rem;
  border-top:1px solid color-mix(in srgb,var(--adt-tone) 14%,var(--border));
  background:linear-gradient(180deg,transparent,color-mix(in srgb,var(--adt-tone) 5%,transparent));
}
.adt-hint{display:inline-flex;align-items:center;gap:.45rem;font-size:.75rem;color:var(--fg-muted)}
.adt-kbd{padding:.1rem .4rem;border-radius:6px;font-family:var(--font-mono);font-size:.68rem;border:1px solid var(--border);background:color-mix(in srgb,var(--fg) 4%,transparent)}
.adt-btn{
  color:var(--adt-ink);
  background-color:color-mix(in srgb,var(--adt-tone) 12%,transparent);border-color:color-mix(in srgb,var(--adt-tone) 30%,transparent);
  --btn-contact:color-mix(in srgb,var(--adt-tone) 14%,transparent);--btn-lift:color-mix(in srgb,var(--adt-tone) 32%,transparent);
  --btn-hi-fill:color-mix(in srgb,var(--adt-tone) 20%,transparent);--btn-hi-border:color-mix(in srgb,var(--adt-tone) 55%,transparent);
}

.adt-close:focus-visible,.adt-copy:focus-visible,.adt-tab:focus-visible,.adt-more:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
.adt-body::-webkit-scrollbar{width:6px}
.adt-diff::-webkit-scrollbar{height:6px}
.adt-body::-webkit-scrollbar-thumb,.adt-json::-webkit-scrollbar-thumb,.adt-diff::-webkit-scrollbar-thumb{background:#001ADB;border-radius:3px}

@keyframes adt-fade{from{opacity:0}}
@keyframes adt-in{from{opacity:0;transform:translateY(16px) scale(var(--motion-enter-scale,.96))}}
@keyframes adt-out{to{opacity:0;transform:translateY(8px) scale(.98)}}
@keyframes adt-card-in{from{opacity:0;transform:translateY(8px)}}
@keyframes adt-draw{to{stroke-dashoffset:0}}
@keyframes adt-pop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:scale(1)}}
@keyframes adt-halo{0%{opacity:0;transform:scale(.8)}45%{opacity:.95;transform:scale(1.1)}100%{opacity:.55;transform:scale(1)}}

/* Sin movimiento: todo aparece ya asentado (las pausas de animation-delay no las anula la regla global). */
@media (prefers-reduced-motion:reduce){
  .adt-scrim,.adt-panel,.adt-card,.adt-halo,.adt-medal-icon{animation:none}
  .adt-ring{animation:none;stroke-dashoffset:0}
  .adt-root.is-leaving .adt-panel{animation:none;opacity:0}
}
@media (max-width:560px){
  .adt-grid{grid-template-columns:minmax(0,1fr)}
  .adt-head{padding:1.25rem 3.5rem 1rem 1.1rem;gap:.85rem}
  .adt-body{padding-inline:1.1rem}
  .adt-foot{padding-inline:1.1rem}
  .adt-hint{display:none}
  .adt-kv-row{grid-template-columns:minmax(0,1fr)}
  .adt-diff-table{min-width:25rem}
  .adt-medal{width:3.5rem;height:3.5rem}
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

/* ─── Ayudantes del modal de detalle ─────────────────────────────────────── */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ADT_TONES = ["green", "amber", "rose", "brand", "muted"];

/** Aplana el detalle (objeto anidado) en filas clave/valor legibles. Máx. 3 niveles y 80 filas. */
function flattenDetails(value, prefix = "", depth = 0, out = []) {
  if (out.length >= 80) return out;
  if (value !== null && typeof value === "object") {
    const isArr = Array.isArray(value);
    if (isArr && value.every((v) => v === null || typeof v !== "object")) {
      if (prefix) out.push({ path: prefix, value: value.length ? value.map((v) => String(v)).join(", ") : "[]" });
      return out;
    }
    if (depth >= 3) {
      if (prefix) out.push({ path: prefix, value: JSON.stringify(value) });
      return out;
    }
    const entries = isArr ? value.map((v, i) => [String(i), v]) : Object.entries(value);
    if (!entries.length) {
      if (prefix) out.push({ path: prefix, value: isArr ? "[]" : "{}" });
      return out;
    }
    for (const [k, v] of entries) {
      const path = isArr ? `${prefix}[${k}]` : prefix ? `${prefix}.${k}` : k;
      flattenDetails(v, path, depth + 1, out);
    }
    return out;
  }
  if (prefix) out.push({ path: prefix, value });
  return out;
}

/* Etiquetas humanas para las claves técnicas del detalle. La idea no es
   esconder el registro, sino decir lo mismo sin obligar a leer IDs: el
   objeto afectado ya se presenta arriba con nombre; aquí cada campo se
   nombra en lenguaje de la página y los UUID viajan cortos (el completo
   queda en el tooltip negro premium del gestor global). */
function DETAIL_FIELD_LABELS(L) {
  return {
    userName: L("Usuario", "User"),
    userEmail: L("Correo electrónico", "Email"),
    email: L("Correo electrónico", "Email"),
    username: L("Usuario (acceso)", "Username"),
    userRole: L("Rol", "Role"),
    role: L("Rol", "Role"),
    entityName: L("Entidad", "Entity"),
    entityCode: L("Código de la entidad", "Entity code"),
    formTitle: L("Formulario", "Form"),
    title: L("Título", "Title"),
    categoryName: L("Categoría", "Category"),
    categoryCode: L("Código de la categoría", "Category code"),
    category: L("Categoría", "Category"),
    accessUrlSlug: L("Enlace de acceso", "Access link"),
    newAccessUrlSlug: L("Enlace nuevo", "New link"),
    slug: L("Enlace de acceso", "Access link"),
    accessUrlId: L("URL de acceso (ID)", "Access URL (ID)"),
    scopeEntityId: L("Entidad (ID)", "Entity (ID)"),
    entityId: L("Entidad (ID)", "Entity (ID)"),
    name: L("Nombre", "Name"),
    name_es: L("Nombre (ES)", "Name (ES)"),
    name_en: L("Nombre (EN)", "Name (EN)"),
    code: L("Código", "Code"),
    shortName: L("Siglas", "Short name"),
    isActive: L("Activa", "Active"),
    is_active: L("Activa", "Active"),
    isArchived: L("Archivado", "Archived"),
    isFavorite: L("Favorito", "Favorite"),
    creationSource: L("Origen", "Source"),
    from: L("Antes", "Before"),
    to: L("Después", "After"),
    visibility: L("Visibilidad", "Visibility"),
    status: L("Estado", "Status"),
    published: L("Publicado", "Published"),
    description: L("Descripción", "Description"),
    questionsCount: L("Número de preguntas", "Questions count"),
    logo: L("Logotipo", "Logo"),
    image: L("Imagen del bloque", "Block image"),
    keys: L("Claves modificadas", "Changed keys"),
    reason: L("Motivo", "Reason"),
    evicted: L("Sesiones cerradas", "Closed sessions"),
    revokedOthers: L("Otras sesiones cerradas", "Other sessions closed"),
    jti: L("Sesión (ID)", "Session (ID)"),
  };
}

function detailFieldLabel(path, L, action = "") {
  const labels = DETAIL_FIELD_LABELS(L);
  if (labels[path]) return labels[path];
  if ((path === "from" || path === "to") && String(action).includes("visibility")) {
    return path === "from"
      ? L("Visibilidad anterior", "Previous visibility")
      : L("Visibilidad nueva", "New visibility");
  }
  return path;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i;
const VISIBILITY_LABELS = {
  public: ["Público", "Public"],
  unlisted: ["Privado (solo enlace)", "Private (link only)"],
  private: ["Restringido (con acceso)", "Restricted (sign-in)"],
};
const SOURCE_LABELS = {
  template: ["Plantilla", "Template"],
  blank: ["En blanco", "Blank"],
  ai: ["Generado con IA", "AI-generated"],
};
const REASON_LABELS = {
  disabled: ["Correo no configurado", "Mail not configured"],
  mail_not_configured: ["Correo no configurado", "Mail not configured"],
};
const ENTITY_CATEGORY_LABEL_KEYS = {
  organos_estatales: "entityCategoryStateBodies",
  oace: "entityCategoryOaceMinistries",
  financieras: "entityCategoryFinancial",
  rectoras: "entityCategoryGoverning",
  locales: "entityCategoryPeoplesPower",
};

function humanCodedValue(map, value, isEs) {
  const hit = map[String(value)];
  return hit ? (isEs ? hit[0] : hit[1]) : null;
}

function FieldValue({ value, isEs, path = "", action = "", rt }) {
  if (value === null || value === undefined || value === "") return <span className="adt-nil">—</span>;
  if (typeof value === "boolean") {
    return (
      <span className="adt-bool" data-v={String(value)}>
        {value ? (isEs ? "Sí" : "Yes") : "No"}
      </span>
    );
  }
  if (typeof value === "number") return <span className="adt-mono">{value}</span>;
  // Defensa: ningún objeto/array llega a pintarse como «[object Object]».
  if (typeof value === "object") {
    return <span className="adt-mono">{JSON.stringify(value)}</span>;
  }
  const s = String(value);
  // Códigos técnicos → palabra entendible sin abrir el JSON.
  if ((path === "role" || path === "userRole") && rt) {
    return <>{formatRole(s, rt)}</>;
  }
  if (path === "visibility" || ((path === "from" || path === "to") && String(action).includes("visibility"))) {
    const label = humanCodedValue(VISIBILITY_LABELS, s, isEs);
    if (label) return <>{label}</>;
  }
  if (path === "status") {
    if (s === "draft") return <>{rt ? rt("statusDraft") : isEs ? "Borrador" : "Draft"}</>;
    if (s === "published") return <>{rt ? rt("statusPublished") : isEs ? "Publicado" : "Published"}</>;
  }
  if (path === "category" && ENTITY_CATEGORY_LABEL_KEYS[s] && rt) {
    return <>{rt(ENTITY_CATEGORY_LABEL_KEYS[s])}</>;
  }
  if (
    ((path === "logo" && s.startsWith("/form-logos/")) ||
      (path === "image" && s.startsWith("/form-images/")))
  ) {
    const [cleanPath, query = ""] = s.split("?");
    const version = new URLSearchParams(query).get("v");
    return (
      <span className="adt-mono" title={s}>
        {cleanPath}
        {version ? ` · v${version}` : ""}
      </span>
    );
  }
  if (path === "creationSource") {
    const label = humanCodedValue(SOURCE_LABELS, s, isEs);
    if (label) return <>{label}</>;
  }
  if (path === "reason") {
    const label = humanCodedValue(REASON_LABELS, s, isEs);
    if (label) return <>{label}</>;
  }
  if (ISO_DATE_RE.test(s)) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return <span title={s}>{d.toLocaleString(isEs ? "es" : "en")}</span>;
  }
  // UUID suelto (URL de acceso, entidad de alcance…): corto y con el
  // completo al pasar el ratón, en vez de tapar la fila con 36 caracteres.
  if (UUID_RE.test(s) && s.length > 8) {
    return (
      <span className="adt-mono" title={s}>
        {s.slice(0, 8)}…
      </span>
    );
  }
  return <>{s}</>;
}

/**
 * Tabla real «Campo / Antes / Después» de una modificación (formulario,
 * usuario, entidad, URL de acceso, categoría…). Componente puro (sin hooks)
 * para poder renderizarlo de forma aislada y en pruebas SSR. Sin diferencias
 * registradas muestra un mensaje localizado en vez de una tabla vacía.
 */
const AUDIT_TABLE_FALLBACK_TEXT = {
  auditDetailChangedField: ["Campo", "Field"],
  auditDetailBefore: ["Antes", "Before"],
  auditDetailAfter: ["Después", "After"],
  auditDetailNoChanges: [
    "No se registraron diferencias de antes y después para esta modificación.",
    "No before/after differences were recorded for this modification.",
  ],
};

export function AuditChangesTable({
  changes,
  action = "",
  isEs = true,
  L = (es, en) => (isEs ? es : en),
  rt = null,
  t = (key) => {
    const hit = AUDIT_TABLE_FALLBACK_TEXT[key];
    return hit ? L(hit[0], hit[1]) : key;
  },
}) {
  const rows = Array.isArray(changes?.rows) ? changes.rows : [];
  if (!rows.length) {
    return <p className="adt-diff-empty">{t("auditDetailNoChanges")}</p>;
  }
  return (
    <div className="adt-diff">
      <table className="adt-diff-table">
        <thead>
          <tr>
            <th scope="col">{t("auditDetailChangedField")}</th>
            <th scope="col">{t("auditDetailBefore")}</th>
            <th scope="col">{t("auditDetailAfter")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{detailFieldLabel(row.key, L, action)}</th>
              <td className="adt-diff-before">
                <FieldValue value={row.before} isEs={isEs} path={row.key} action={action} rt={rt} />
              </td>
              <td className="adt-diff-after">
                <FieldValue value={row.after} isEs={isEs} path={row.key} action={action} rt={rt} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CopyBtn({ done, onClick, label }) {
  return (
    <BlackTip label={label}>
      <button type="button" className="adt-copy" data-done={done ? "true" : undefined} onClick={onClick} aria-label={label}>
        {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </button>
    </BlackTip>
  );
}

/** Texto relativo («hace 3 horas») para la fecha del registro. */
function relativeTime(date, locale) {
  const diff = (date.getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 2592000) return rtf.format(Math.round(diff / 86400), "day");
  if (abs < 31536000) return rtf.format(Math.round(diff / 2592000), "month");
  return rtf.format(Math.round(diff / 31536000), "year");
}

/* Modal de detalle de una entrada de bitácora — «Cristal tintado».
   Cuadrícula con todo el registro: resumen, actor, IP, fecha, ID, objeto
   afectado, campos del detalle y JSON (del detalle o del registro completo).
   El tono sale de la acción (formatAction.tone); el medallón dibuja su anillo
   alrededor del icono de la acción. Los estilos son DETAIL_MODAL_CSS (arriba). */
function AuditDetailModal({ log, onClose, rt }) {
  const { language, t } = useLanguage();
  const isEs = language !== "en";
  const L = (es, en) => (isEs ? es : en);
  const locale = isEs ? "es" : "en";

  const uid = useId();
  const titleId = `${uid}-title`;
  const leadId = `${uid}-lead`;
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const closeTimer = useRef(null);
  const copyTimer = useRef(null);

  const [leaving, setLeaving] = useState(false);
  const [copied, setCopied] = useState(null);

  const safeLog = log || {};
  const { summary, raw } = formatDetail(
    log || { details: {}, action: "", entityType: "", entityId: "" },
    rt
  );
  const formatted = formatAction(safeLog.action || "", rt);
  const actor = formatActor(safeLog, rt);
  const ipLabel = formatIP(safeLog.ip || "", rt);
  const system = isSystemAction(safeLog.action || "");

  // Elemento afectado resuelto POR TIPO: en un user.create el titular es la
  // persona (nombre, o su correo), no la entidad de contexto ni el UUID.
  // `target.secondary` junta correo/rol/entidad/código para decidir rápido.
  const detailsMap = safeLog.details || {};
  const target = getAuditTarget(safeLog, rt);
  const targetName = target.name;
  const targetTypeLabels = {
    user: L("Usuario", "User"),
    entity: L("Entidad", "Entity"),
    form: L("Formulario", "Form"),
    category: L("Categoría", "Category"),
    access_url: L("URL de acceso", "Access URL"),
    settings: L("Configuración", "Settings"),
    session: L("Sesión", "Session"),
  };
  const targetTypeLabel = targetTypeLabels[target.type] || target.type || "-";

  const created = useMemo(() => {
    const d = safeLog.createdAt ? new Date(safeLog.createdAt) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  }, [safeLog.createdAt]);
  const fullDate = created
    ? created.toLocaleString(locale, { dateStyle: "long", timeStyle: "medium" })
    : "-";
  const relDate = useMemo(() => (created ? relativeTime(created, locale) : ""), [created, locale]);

  // El detalle llega como texto JSON: se parsea sin que un valor raro rompa el modal.
  const details = useMemo(() => {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }, [raw]);
  const fields = useMemo(() => flattenDetails(details), [details]);
  // Antes/después de las modificaciones: la sección monta siempre la tabla
  // real (o su estado localizado sin diffs) y nunca duplica el volcado plano.
  const changes = useMemo(() => getAuditChanges(safeLog), [safeLog]);
  const modified = isAuditModification(safeLog.action);
  const isCreation = isAuditCreation(safeLog.action);
  const detailTitle = t(
    modified
      ? "auditDetailModifiedTitle"
      : isCreation
        ? "auditDetailCreatedTitle"
        : "auditDetailFieldsTitle",
  );
  // Campos TAL COMO se muestran: sin duplicar lo que ya dice el sistema
  // (tipo/ID del objeto en su tarjeta, nombre canónico ya presentado como
  // titular) y sin claves alias que repiten el mismo valor dos veces.
  const dEntityName = detailsMap.entityName;
  const dFormTitle = detailsMap.formTitle;
  const dUserName = detailsMap.userName;
  const dCategoryName = detailsMap.categoryName;
  const dUserEmail = detailsMap.userEmail;
  const dAccessUrlSlug = detailsMap.accessUrlSlug;
  const dSlug = detailsMap.slug;
  const dCodeShown = detailsMap.entityCode || detailsMap.categoryCode;
  const displayFields = useMemo(
    () =>
      fields.filter((f) => {
        if (f.path === "changes" || f.path.startsWith("changes.")) return false;
        if (f.path === "entityType" || f.path === "entityId") return false;
        if (f.path === "scopeEntityId" && dEntityName) return false;
        if (f.path === "accessUrlId" && (dAccessUrlSlug || dSlug)) return false;
        if (f.path === "name" && (dEntityName || dFormTitle || dUserName || dCategoryName)) return false;
        if (f.path === "title" && dFormTitle) return false;
        if (f.path === "name_es" && dCategoryName) return false;
        if (f.path === "email" && dUserEmail) return false;
        if (f.path === "slug" && dAccessUrlSlug) return false;
        if (f.path === "code" && dCodeShown) return false;
        return true;
      }),
    [fields, dEntityName, dFormTitle, dUserName, dCategoryName, dUserEmail, dAccessUrlSlug, dSlug, dCodeShown],
  );

  const [jsonView, setJsonView] = useState(raw ? "details" : "record");
  const [jsonOpen, setJsonOpen] = useState(false);
  const shown = jsonView === "record" || details === null ? safeLog : details;
  const shownText = useMemo(
    () => (jsonView === "record" || details === null ? JSON.stringify(safeLog, null, 2) : JSON.stringify(details, null, 2)),
    [jsonView, details, safeLog]
  );
  const jsonHtml = useMemo(() => renderJson(shown), [shown]);
  const collapsible = shownText.split("\n").length > 10;

  const tone = ADT_TONES.includes(formatted.tone) ? formatted.tone : "muted";
  const Icon = ACTION_ICONS[formatted.icon] ?? ACTION_ICONS.ScrollText;
  const recordId = String(safeLog._id ?? "");
  const initials =
    (actor.primary || "?")
      .split(/\s+/)
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Salida animada: se desmonta cuando termina la animación (180 ms).
  const requestClose = useCallback(() => {
    if (closeTimer.current) return;
    setLeaving(true);
    closeTimer.current = setTimeout(() => onCloseRef.current?.(), 180);
  }, []);

  // Foco en «Cerrar», trampa de foco, Escape, scroll de fondo bloqueado y foco devuelto al cerrar.
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        requestClose();
        return;
      }
      if (e.key !== "Tab") return;
      const focusables = panelRef.current?.querySelectorAll("button:not(:disabled)");
      if (!focusables?.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      clearTimeout(closeTimer.current);
      clearTimeout(copyTimer.current);
      previouslyFocused?.focus?.();
    };
  }, [requestClose]);

  const copy = async (text, key, message) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(null), 1600);
      toast.success(message ?? L("Copiado", "Copied"));
    } catch {
      toast.error(L("No se pudo copiar", "Couldn't copy"));
    }
  };

  if (!log || typeof document === "undefined") return null;

  return createPortal(
    <>
      <style>{DETAIL_MODAL_CSS}</style>
      <div className={`adt-root${leaving ? " is-leaving" : ""}`} data-tone={tone}>
        <div className="adt-scrim" aria-hidden="true" onClick={requestClose} />

        <div
          ref={panelRef}
          className="adt-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={summary ? leadId : undefined}
        >
          <span className="adt-grain" aria-hidden="true" />

          <header className="adt-head">
            <span className="adt-medal" aria-hidden="true">
              <span className="adt-halo" />
              <span className="adt-disc" />
              <svg viewBox="0 0 72 72" fill="none">
                <circle className="adt-track" cx="36" cy="36" r="32" />
                <circle className="adt-ring" cx="36" cy="36" r="32" pathLength={1} />
              </svg>
              <span className="adt-medal-icon">{Icon}</span>
            </span>

            <div className="adt-titles">
              <h2 id={titleId} className="adt-title">
                {formatted.label}
              </h2>
              <div className="adt-meta">
                <span className="adt-code" title={safeLog.action}>
                  {safeLog.action || "-"}
                </span>
                {relDate && <span className="adt-when">{relDate}</span>}
              </div>
            </div>

            <button type="button" onClick={requestClose} aria-label={rt("auditCloseDetail")} className="adt-close">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div className="adt-body">
            <div className="adt-grid">
              {/* Resumen */}
              <section className="adt-card adt-card--wide adt-card--lead" style={{ "--i": 0 }}>
                <h3 className="adt-label">
                  <span className="adt-label-icon"><ScrollText aria-hidden="true" /></span>
                  {rt("auditSummary")}
                </h3>
                <p id={leadId} className="adt-lead">{summary || "-"}</p>
              </section>

              {/* Actor */}
              <section className="adt-card" style={{ "--i": 1 }}>
                <h3 className="adt-label">
                  <span className="adt-label-icon"><UserRound aria-hidden="true" /></span>
                  {rt("auditActor")}
                </h3>
                <div className="adt-actor">
                  <span className="adt-avatar" aria-hidden="true">{initials}</span>
                  <div className="min-w-0">
                    <p className="adt-val">{actor.primary || rt("auditUnknownActor")}</p>
                    {actor.secondary && <p className="adt-sub">{actor.secondary}</p>}
                  </div>
                </div>
                {system && <span className="adt-sys">{L("Acción de sistema", "System action")}</span>}
              </section>

              {/* IP */}
              <section className="adt-card" style={{ "--i": 2 }}>
                <h3 className="adt-label">
                  <span className="adt-label-icon"><Globe aria-hidden="true" /></span>
                  {rt("auditIpLabel")}
                </h3>
                <div className="adt-row">
                  <p className="adt-val adt-mono">{ipLabel || rt("auditIpNotRegistered")}</p>
                  {safeLog.ip && (
                    <CopyBtn
                      done={copied === "ip"}
                      onClick={() => copy(String(safeLog.ip), "ip")}
                      label={L("Copiar IP", "Copy IP")}
                    />
                  )}
                </div>
              </section>

              {/* Fecha y hora */}
              <section className="adt-card" style={{ "--i": 3 }}>
                <h3 className="adt-label">
                  <span className="adt-label-icon"><Clock aria-hidden="true" /></span>
                  {L("Fecha y hora", "Date & time")}
                </h3>
                <p className="adt-val">{fullDate}</p>
                {relDate && <p className="adt-sub">{relDate}</p>}
              </section>

              {/* ID del registro */}
              <section className="adt-card" style={{ "--i": 4 }}>
                <h3 className="adt-label">
                  <span className="adt-label-icon"><Hash aria-hidden="true" /></span>
                  {L("ID del registro", "Record ID")}
                </h3>
                <div className="adt-row">
                  <p className="adt-val adt-mono">{recordId || "-"}</p>
                  {recordId && (
                    <CopyBtn
                      done={copied === "id"}
                      onClick={() => copy(recordId, "id")}
                      label={L("Copiar ID del registro", "Copy record ID")}
                    />
                  )}
                </div>
              </section>

              {/* Objeto afectado */}
              {(safeLog.entityType || safeLog.entityId || targetName) && (
                <section className="adt-card adt-card--wide" style={{ "--i": 5 }}>
                  <h3 className="adt-label">
                    <span className="adt-label-icon"><Target aria-hidden="true" /></span>
                    {L("Objeto afectado", "Affected object")}
                  </h3>
                  <dl className="adt-kv">
                    <div className="adt-kv-row">
                      <dt>{L("elemento", "element")}</dt>
                      <dd>
                        {targetName ? (
                          <>
                            <p className="adt-val">{targetName}</p>
                            {target.secondary && <p className="adt-sub">{target.secondary}</p>}
                          </>
                        ) : (
                          <>
                            <p className="adt-val">
                              {L("Sin nombre registrado", "No name recorded")}
                            </p>
                            <p className="adt-sub">
                              {L(
                                "Este registro es anterior al guardado del nombre del elemento; se conserva su ID para identificarlo.",
                                "This record predates name snapshots; its ID is kept for identification.",
                              )}
                            </p>
                          </>
                        )}
                      </dd>
                    </div>
                    {safeLog.entityType && (
                      <div className="adt-kv-row">
                        <dt>{L("tipo", "type")}</dt>
                        <dd className="adt-row">
                          <span>
                            <span className="adt-val">{targetTypeLabel}</span>{" "}
                            <span className="adt-sub adt-mono">({String(safeLog.entityType)})</span>
                          </span>
                        </dd>
                      </div>
                    )}
                    {safeLog.entityId && (
                      <div className="adt-kv-row">
                        <dt>{L("id", "id")}</dt>
                        <dd className="adt-row">
                          <span className="adt-mono">{String(safeLog.entityId)}</span>
                          <CopyBtn
                            done={copied === "entity"}
                            onClick={() => copy(String(safeLog.entityId), "entity")}
                            label={L("Copiar ID del objeto", "Copy object ID")}
                          />
                        </dd>
                      </div>
                    )}
                  </dl>
                </section>
              )}

              {/* Detalles del elemento: tabla antes/después al modificar, campos del elemento al crear o en el resto */}
              {modified ? (
                <section className="adt-card adt-card--wide" style={{ "--i": 6 }}>
                  <h3 className="adt-label">
                    <span className="adt-label-icon"><ArrowLeftRight aria-hidden="true" /></span>
                    {detailTitle}
                    <span className="adt-label-end adt-mono">{changes?.rows.length ?? 0}</span>
                  </h3>
                  <AuditChangesTable
                    changes={changes}
                    action={safeLog.action}
                    isEs={isEs}
                    L={L}
                    rt={rt}
                    t={t}
                  />
                </section>
              ) : displayFields.length > 0 ? (
                <section className="adt-card adt-card--wide" style={{ "--i": 6 }}>
                  <h3 className="adt-label">
                    <span className="adt-label-icon"><Files aria-hidden="true" /></span>
                    {detailTitle}
                    <span className="adt-label-end adt-mono">{displayFields.length}</span>
                  </h3>
                  <dl className="adt-kv">
                    {displayFields.map((f) => (
                      <div className="adt-kv-row" key={f.path}>
                        <dt>{detailFieldLabel(f.path, L, safeLog.action)}</dt>
                        <dd><FieldValue value={f.value} isEs={isEs} path={f.path} action={safeLog.action} rt={rt} /></dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ) : (
                <section className="adt-card adt-card--wide" style={{ "--i": 6 }}>
                  <h3 className="adt-label">
                    <span className="adt-label-icon"><Files aria-hidden="true" /></span>
                    {detailTitle}
                  </h3>
                  <p className="adt-sub">
                    {L(
                      "Sin campos adicionales: este registro solo conserva la acción, el actor, la IP y la fecha (arriba).",
                      "No additional fields: this record only keeps the action, actor, IP and date (above).",
                    )}
                  </p>
                </section>
              )}

              {/* JSON técnico */}
              <section className="adt-card adt-card--wide" style={{ "--i": 7 }}>
                <h3 className="adt-label">
                  <span className="adt-label-icon"><Braces aria-hidden="true" /></span>
                  {rt("auditTechnicalData")}
                  <span className="adt-label-end">
                    {raw && (
                      <span className="adt-tabs" role="group" aria-label={rt("auditTechnicalData")}>
                        <button type="button" className="adt-tab" aria-pressed={jsonView === "details"} onClick={() => setJsonView("details")}>
                          {L("Detalle", "Details")}
                        </button>
                        <button type="button" className="adt-tab" aria-pressed={jsonView === "record"} onClick={() => setJsonView("record")}>
                          {L("Registro completo", "Full record")}
                        </button>
                      </span>
                    )}
                    <CopyBtn
                      done={copied === "json"}
                      onClick={() => copy(shownText, "json", rt("auditJsonCopied"))}
                      label={rt("auditCopyJson")}
                    />
                  </span>
                </h3>
                <div className="adt-jsonwrap" data-collapsed={collapsible && !jsonOpen ? "true" : "false"}>
                  <pre className="adt-json" dangerouslySetInnerHTML={{ __html: jsonHtml }} />
                  {collapsible && (
                    <button type="button" className="adt-more" aria-expanded={jsonOpen} onClick={() => setJsonOpen((v) => !v)}>
                      {jsonOpen ? t("auditDetailCollapse") : t("auditDetailShowAll")}
                      <ChevronDown aria-hidden="true" />
                    </button>
                  )}
                </div>
              </section>
            </div>
          </div>

          <footer className="adt-foot">
            <span className="adt-hint">
              <kbd className="adt-kbd">Esc</kbd>
              {t("auditDetailCloseHint")}
            </span>
            <button
              ref={closeRef}
              type="button"
              onClick={requestClose}
              className="adt-btn btn-subtle btn-relief btn-hi btn-press btn-focus inline-flex items-center justify-center rounded-[14px] border px-6 py-2.5 text-sm font-semibold"
            >
              {rt("auditClose")}
            </button>
          </footer>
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

/* Aura de luz: div absoluto con blur-lg que se revela al hover/foco del
   envoltorio, muy tenue (15 %) para que no lea como una segunda sombra.
   Se apaga por completo cuando el botón está deshabilitado. */
.aud-aura{background:color-mix(in srgb,var(--accent) 15%,transparent)}
.aud-wrap:has(.aud-btn:disabled) .aud-aura{opacity:0!important}

/* Superficie de vidrio (bg-surface-2/70 + backdrop-blur-md + border transparent
   vienen por clases de Tailwind). El borde visible lo pintan ::before/::after,
   que cubren el área del borde con inset:-1px. El recorte (overflow) vive en
   .aud-clip, no en el botón, para no cortar esos pseudo-elementos. */
.aud-btn{
  --aud-edge:color-mix(in srgb,var(--accent) 34%,var(--border,rgba(120,120,140,.35)));
  position:relative;isolation:isolate;cursor:pointer;
  -webkit-tap-highlight-color:transparent;
  /* Sombra contenida: contacto de 1 px al 4 % y filo superior suave; la
     elevación la cuentan el borde orbital y el chip, no un halo grande. */
  box-shadow:0 1px 1px rgba(15,23,42,.04),inset 0 1px 0 rgba(255,255,255,.22);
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
  /* Solo un tinte de elevación corto y suave (4 px/12 px al 28 %), en vez
     del halo corporal anterior (12 px/28 px al 65 %) que duplicaba el aura. */
  box-shadow:0 4px 12px -6px color-mix(in srgb,var(--accent) 28%,transparent),0 1px 1px rgba(15,23,42,.04),inset 0 1px 0 rgba(255,255,255,.22);
}
.aud-btn:not(:disabled):active{transform:scale(.97)}

/* Foco: anillo (ring-2, 30 % de opacidad) con ring-offset-1, sin outline */
.aud-btn:focus-visible{
  outline:none;
  box-shadow:0 0 0 1px var(--color-surface,#fff),0 0 0 3px color-mix(in srgb,var(--accent) 30%,transparent),0 1px 1px rgba(15,23,42,.04),inset 0 1px 0 rgba(255,255,255,.22);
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

/* Envoltorio común: «relative group» + aura de luz (blur-lg, tenue) detrás del botón. */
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

const AUD_BTN_BASE =
  "aud-btn inline-flex h-10 items-center gap-2.5 rounded-[14px] border border-transparent bg-surface-2/70 backdrop-blur-md pl-1 pr-1 text-left sm:pr-4";

function ReconnectButton({ onReconnect, rt }) {
  const [busy, setBusy] = useState(false);

  // El botón no es un gesto visual: espera la resincronización completa que
  // hace el padre (reabrir el SSE Y recargar la tabla desde el servidor).
  // El estado «ocupado» dura lo que dure esa recarga, sin temporizador fijo.
  const handleClick = async () => {
    if (busy) return;
    toast.info(rt("auditReconnectToast"));
    setBusy(true);
    try {
      await onReconnect?.();
    } finally {
      setBusy(false);
    }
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
  const [searchParams, setSearchParams] = useSearchParams();
  const logId = searchParams.get("logId");
  const [logs, setLogs] = useState([]);
  const [group, setGroup] = useState("");
  const [loading, setLoading] = useState(true);
  const [density, setDensity] = useState("a");
  const [sortBy, setSortBy] = useState("recent");
  const [query, setQuery] = useState("");
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [detailLog, setDetailLog] = useState(null);
  const [directAuditDetail, setDirectAuditDetail] = useState(null);

  const [allLogs, setAllLogs] = useState([]);
  const currentDirectAuditDetail = logId && directAuditDetail?.id === logId
    ? directAuditDetail
    : null;
  const selectedDetailLog = logId
    ? (currentDirectAuditDetail?.status === "loaded" ? currentDirectAuditDetail.log : null)
    : detailLog;
  const detailLoading = Boolean(logId && !currentDirectAuditDetail);
  const detailUnavailable = currentDirectAuditDetail?.status === "unavailable";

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

  /* El grupo decide el alcance de la consulta (va al servidor como `group`,
     prefijo de acción): recorta el conjunto en el origen en vez de traer 200
     registros para descartar 190 en el navegador. Se piden dos conjuntos:
     · la lista ya filtrada por grupo (sin acciones de sistema, para la tabla);
     · las últimas 200 sin filtrar, SOLO para las tarjetas «Accesos locales»
       y «Fallos», que son globales: si salieran del conjunto filtrado, al
       elegir Cuentas/Entidades pondrían siempre 0 (los `auth.*` no empiezan
       por `user.`/`entity.`/`access_url.`). Con el grupo «Todo» ambas
       respuestas coinciden y no se duplica la petición. */
  const loadSeqRef = useRef(0);
  const load = useCallback(() => {
    // Secuencia de carga: si se cambia de grupo con otra petición en vuelo,
    // la respuesta vieja no debe sobrescribir a la nueva (ni apagar su
    // «cargando» ni lanzar su error).
    const seq = ++loadSeqRef.current;
    setLoading(true);
    const filtered = adminApi.audit({ group, limit: 200 });
    const global = group ? adminApi.audit({ limit: 200 }) : filtered;
    return Promise.all([filtered, global])
      .then(([d, g]) => {
        if (seq !== loadSeqRef.current) return;
        setAllLogs(g.logs);
        const userLogs = d.logs.filter((l) => !isSystemAction(l.action));
        setLogs(userLogs);
      })
      .catch((e) => {
        if (seq === loadSeqRef.current) notifyError(e);
      })
      .finally(() => {
        if (seq === loadSeqRef.current) setLoading(false);
      });
  }, [group]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!logId) return undefined;

    let active = true;
    adminApi.auditLog(logId)
      .then((log) => {
        if (!active) return;
        if (String(log?._id || "") !== logId) {
          setDirectAuditDetail({ id: logId, status: "unavailable" });
          return;
        }
        setDirectAuditDetail({ id: logId, status: "loaded", log });
      })
      .catch((error) => {
        if (!active) return;
        if (error?.response?.status === 404) {
          setDirectAuditDetail({ id: logId, status: "unavailable" });
        } else {
          notifyError(error);
          setDirectAuditDetail({ id: logId, status: "error" });
        }
      });
    return () => { active = false; };
  }, [logId]);

  const closeDetail = useCallback(() => {
    setDetailLog(null);
    if (!searchParams.has("logId")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("logId");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  // Purga manual
  const handleManualPurge = async () => {
    setPurging(true);
    try {
      const result = await adminApi.auditRetentionPurge();
      setAuditRetentionStatus(result);
      // Recargar logs después de purga (load ya notifica si la recarga falla)
      await load();
    } catch (err) {
      notifyError(err);
    } finally {
      setPurging(false);
    }
  };

  // SSE en tiempo real para auditoría: al recibir un nuevo log, lo insertamos
  // al principio del conjunto global (tarjetas) siempre, y en la tabla solo
  // si no es acción de sistema y coincide con el grupo actual (o no hay grupo).
  const handleAuditCreated = useCallback((newLog) => {
    if (!newLog?.action) return;
    const insertFront = (prev) => {
      const id = newLog._id ?? newLog.id;
      if (id && prev.some((l) => (l._id ?? l.id) === id)) return prev;
      return [newLog, ...prev].slice(0, 200);
    };
    setAllLogs(insertFront);
    if (isSystemAction(newLog.action)) return;
    if (group && !String(newLog.action).startsWith(`${group}.`)) return;
    setLogs(insertFront);
  }, [group]);

  // ÚNICA suscripción SSE de la página (el botón Reconectar la reutiliza).
  // `filterSystemActions: false` a propósito: con `true` el hook descartaría
  // los `auth.*` antes de llegar al handler y las tarjetas globales dejarían
  // de contar logins/fallos en vivo; el descarte para la TABLA lo hace el
  // propio handler. (Antes había dos llamadas a este hook: dos EventSource
  // recibiendo cada log; la deduplicación por _id ocultaba los duplicados.)
  const { reconnect } = useRealtimeAudit({
    enabled: true,
    filterSystemActions: false,
    onAuditCreated: handleAuditCreated,
  });

  // Reconectar = resincronizar SOLO la Bitácora, como una carga de página:
  // se reabre la suscripción SSE y se vuelve a pedir el listado completo
  // (filtrado por grupo + global para las tarjetas) reemplazando las filas
  // por las del servidor —con el Actor ya resuelto por el JOIN—. Antes el
  // botón solo reabría el SSE (sin recargar datos), así que las filas en
  // vivo seguían mostrando «Usuario no identificado / Sistema» hasta
  // recargar la página. El resto de la página (retención, buscador,
  // filtros) no se toca.
  const handleReconnect = useCallback(async () => {
    reconnect();
    await load();
  }, [reconnect, load]);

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
        getAuditTarget(l, rt).name,
        l.entityId,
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
  const filteredLogs = applySpotlightQuery(sortedLogs, spotlightResults, query, (l, i) => `#log-${l._id ?? i}`);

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

  return (
    <div className="animate-page-enter relative mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <PageHeader
          id="audit-page-title"
          variant="log"
          eyebrow={rt("audit")}
          title={rt("auditPageTitle")}
          description={rt("auditPageDescription")}
          icon={ScrollText}
        />

        <section className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3" aria-label={rt("auditSummaryLabel")}>
          <StatTile icon={ScrollText} label={rt("auditRecords")} value={logs.length} />
          <StatTile icon={LogIn} label={rt("auditLocalAccess")} value={stats.logins} />
          <StatTile
            icon={ShieldAlert}
            label={rt("auditFailures")}
            value={stats.failures}
          />
        </section>

        <div className="relative z-30 mt-6">
          <AdminPanel className="p-5 sm:p-6">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,auto)] lg:items-end">
              {/* Envoltorio en bloque (`min-w-0`), como en el resto de páginas
                  con buscador: el campo ocupa su columna y el placeholder se
                  ve entero. Un `flex` aquí lo encogía a su contenido y el
                  texto salía recortado (truncate). */}
              <div className="min-w-0">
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
                      { id: "", label: rt("auditGroupAll"), icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> },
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

        {detailLoading && (
          <p role="status" className="mt-4 text-sm text-muted">{rt("auditLoading")}</p>
        )}
        {detailUnavailable && (
          <p role="status" className="mt-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted">
            {rt("auditDetailUnavailable")}
          </p>
        )}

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
            <ReconnectButton key="audit-reconnect" onReconnect={handleReconnect} rt={rt} />,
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
            { icon: Zap, label: rt("auditColumnAction") },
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

      {selectedDetailLog && (
        <AuditDetailModal log={selectedDetailLog} rt={rt} onClose={closeDetail} />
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
  const formatted = formatAction(log.action, rt, log.details);
  const actor = formatActor(log, rt);
  const ipLabel = formatIP(log.ip, rt);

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
          {/* El botón existe en TODOS los registros: aunque `details` venga
              vacío, el detalle siempre tiene acción, actor, IP, fecha e ID
              que mostrar. Condicionarlo a `raw` dejaba filas sin Detalle. */}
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
