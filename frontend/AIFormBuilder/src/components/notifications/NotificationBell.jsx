import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, CheckCheck, ChevronRight, Clock3, FilePlus2, Sparkles } from "lucide-react";
import { notificationApi } from "../../services/index.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { cn } from "../../lib/utils.js";
import { buildPanelPath, builderPath, siteBuilderPath } from "../../lib/routes.js";
import { useRoleT } from "../../lib/roleI18n.js";
import { formatAuditNotification } from "../../lib/auditFormat.js";
import { isGuest } from "../../lib/roles.js";
import "./NotificationBell.css";

/* ────────────────────────────────────────────────────────────────────────
   NotificationBell — concepto «Aurora Glass».
   Campana: cápsula de cristal que se ilumina cuando hay pendientes, con badge
   de gradiente y halo, y un «campanazo» cuando llega una notificación nueva.
   Panel: fondo sólido opaco (detrás no se ve nada) con aurora de marca, filtro Todas / Sin leer,
   notificaciones agrupadas por día con tiempo relativo y estado vacío propio.
   Estilos en `NotificationBell.css` (prefijo `nb-`): solo tokens de marca,
   claro/oscuro y `prefers-reduced-motion`.
   La lógica (polling cada 15 s, marcar leídas, destino según rol) no cambia.
   ──────────────────────────────────────────────────────────────────────── */

function formatNotificationDate(value, language) {
  return new Intl.DateTimeFormat(language === "es" ? "es-CU" : "en-US", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

/* «hace 5 min», «ayer»… (mismo criterio en es y en). Pasada una semana, fecha corta. */
function relativeTime(value, language, nowLabel) {
  const d = new Date(value);
  if (isNaN(d.getTime())) return "";
  const s = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(s);
  if (abs < 45) return nowLabel;
  const loc = language === "es" ? "es" : "en";
  const rtf = new Intl.RelativeTimeFormat(loc, { numeric: "auto", style: "narrow" });
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (abs < 604800) return rtf.format(Math.round(s / 86400), "day");
  return new Intl.DateTimeFormat(loc, { day: "numeric", month: "short" }).format(d);
}

const isoOf = (value) => {
  const d = new Date(value);
  return isNaN(d.getTime()) ? undefined : d.toISOString();
};

/* Día natural al que pertenece la notificación (hora local). */
function bucketOf(value) {
  const d = new Date(value);
  if (isNaN(d.getTime())) return "earlier";
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(d)) / 86400000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 7 ? "week" : "earlier";
}

/* Estado vacío: campana con ondas y destellos (decorativo, aria-hidden). */
function EmptyArt() {
  return (
    <span className="nb-empty-art" aria-hidden="true">
      <span className="nb-ripple" />
      <span className="nb-ripple nb-ripple--2" />
      <Bell className="nb-empty-bell" strokeWidth={1.6} />
      <Sparkles className="nb-spark nb-spark--1" strokeWidth={2} />
      <Sparkles className="nb-spark nb-spark--2" strokeWidth={2} />
    </span>
  );
}

export function NotificationBell() {
  const { isAuthenticated, user } = useAuth();
  const { t, language } = useLanguage();
  const rt = useRoleT();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("all"); // "all" | "unread"
  const [ringing, setRinging] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const rootRef = useRef(null);
  const btnRef = useRef(null);
  const firstLoad = useRef(true);
  const prevUnread = useRef(null);

  /* El invitado construye en el sitio: su notificación abre
     `/constructor/<id>`, nunca una URL del panel. */
  const enElSitio = !user || isGuest(user);

  /* Textos propios de este componente con ternarios inline (como `NotFound`),
     para no tocar el diccionario global. */
  const es = String(language).startsWith("es");
  const txt = es
    ? {
        all: "Todas",
        unread: "Sin leer",
        now: "ahora",
        today: "Hoy",
        yesterday: "Ayer",
        week: "Esta semana",
        earlier: "Anteriores",
        allClear: "Todo al día",
        emptyTitle: "Nada por aquí",
        noUnread: "No tienes notificaciones sin leer.",
      }
    : {
        all: "All",
        unread: "Unread",
        now: "now",
        today: "Today",
        yesterday: "Yesterday",
        week: "This week",
        earlier: "Earlier",
        allClear: "All caught up",
        emptyTitle: "Nothing here yet",
        noUnread: "You have no unread notifications.",
      };

  const load = async () => {
    if (!isAuthenticated) return;
    try {
      const data = await notificationApi.list();
      /* La primera carga no «suena»: solo las notificaciones que llegan después. */
      if (firstLoad.current) {
        firstLoad.current = false;
        prevUnread.current = data.unreadCount;
      }
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // La campanita no debe interrumpir el resto del dashboard.
    }
  };

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 15000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated]);

  /* Campanazo cuando sube el número de no leídas. */
  useEffect(() => {
    const prev = prevUnread.current;
    prevUnread.current = unreadCount;
    if (prev == null || unreadCount <= prev) return undefined;
    setRinging(true);
    const timer = window.setTimeout(() => setRinging(false), 1400);
    return () => window.clearTimeout(timer);
  }, [unreadCount]);

  /* Cierre con Escape y al pulsar fuera (el panel antes solo se cerraba con la campana). */
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markAllRead = async () => {
    await notificationApi.markAllRead();
    setNotifications((items) => items.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
  };

  const openNotification = async (notification) => {
    if (!notification.isRead) {
      await notificationApi.markRead(notification.id);
      setNotifications((items) => items.map((item) => item.id === notification.id ? { ...item, isRead: true } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
    }
    if (notification.auditLogId) {
      const search = `?logId=${encodeURIComponent(notification.auditLogId)}`;
      window.location.assign(buildPanelPath("auditoria", language, {}, search, user?.entity?.code));
      return;
    }
    if (notification.formId) {
      window.location.assign(enElSitio ? siteBuilderPath(notification.formId) : builderPath(language, notification.formId, {}, user?.entity?.code));
    }
  };

  const toggle = () => {
    setTab("all");
    setOpen((value) => !value);
  };

  const visible = useMemo(
    () => (tab === "unread" ? notifications.filter((n) => !n.isRead) : notifications),
    [notifications, tab],
  );

  /* Grupos por día, respetando el orden que manda el servidor. */
  const groups = useMemo(() => {
    const out = [];
    visible.forEach((n) => {
      const key = bucketOf(n.createdAt);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(n);
      else out.push({ key, items: [n] });
    });
    return out;
  }, [visible]);

  if (!isAuthenticated) return null;

  const label = unreadCount > 0 ? `${t("notifications")}, ${unreadCount} ${t("unreadNotifications")}` : t("notifications");
  let rowIndex = 0;

  return (
    <div ref={rootRef} className="nb-root">
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className="nb-btn"
        data-unread={unreadCount > 0 ? "true" : undefined}
        data-ringing={ringing ? "true" : undefined}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Bell className="nb-bell" strokeWidth={1.9} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="nb-badge" key={unreadCount} aria-hidden="true">
            <span className="nb-badge-ping" />
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="nb-panel" role="dialog" aria-label={t("notifications")}>
          <div className="nb-aurora" aria-hidden="true" />

          <div className="nb-head">
            <div className="nb-head-txt">
              <h2 className="nb-h">{t("notifications")}</h2>
              <p className="nb-sub" aria-live="polite">
                {unreadCount > 0 && <span className="nb-live" aria-hidden="true" />}
                {unreadCount} {t("unreadNotifications")}
              </p>
            </div>
            <button type="button" onClick={markAllRead} disabled={unreadCount === 0} className="nb-mark">
              <CheckCheck strokeWidth={2.2} aria-hidden="true" /> {t("markAllRead")}
            </button>
          </div>

          <div className="nb-seg" role="tablist" data-tab={tab}>
            {[
              { id: "all", text: txt.all, n: notifications.length },
              { id: "unread", text: txt.unread, n: unreadCount },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className="nb-seg-btn"
                onClick={() => setTab(item.id)}
              >
                {item.text}
                <span className="nb-seg-n">{item.n > 99 ? "99+" : item.n}</span>
              </button>
            ))}
          </div>

          <div className="nb-list">
            {visible.length === 0 ? (
              <div className="nb-empty">
                <EmptyArt />
                <h3 className="nb-empty-h">{notifications.length > 0 ? txt.allClear : txt.emptyTitle}</h3>
                <p className="nb-empty-p">{notifications.length > 0 ? txt.noUnread : t("noNotifications")}</p>
              </div>
            ) : (
              groups.map((group) => (
                <section key={`${group.key}-${group.items[0].id}`} className="nb-group-wrap">
                  <h3 className="nb-group">{txt[group.key]}</h3>
                  <ul className="nb-ul">
                    {group.items.map((notification) => {
                      const i = rowIndex++;
                      const auditText = formatAuditNotification(notification, rt);
                      return (
                        <li key={notification.id}>
                          <button
                            type="button"
                            onClick={() => openNotification(notification)}
                            className={cn("nb-item")}
                            data-unread={!notification.isRead ? "true" : undefined}
                            style={{ "--i": i }}
                            title={notification.description}
                          >
                            <span className="nb-ico" aria-hidden="true">
                              <FilePlus2 strokeWidth={2} />
                            </span>
                            <span className="nb-body">
                              <span className="nb-title">{auditText?.title || notification.title}</span>
                              <span className="nb-desc">{auditText?.description || notification.description}</span>
                              <span className="nb-meta">
                                <Clock3 strokeWidth={2.2} aria-hidden="true" />
                                <time dateTime={isoOf(notification.createdAt)} title={isoOf(notification.createdAt) ? formatNotificationDate(notification.createdAt, language) : undefined}>
                                  {relativeTime(notification.createdAt, language, txt.now)}
                                </time>
                              </span>
                            </span>
                            <ChevronRight className="nb-go" strokeWidth={2.2} aria-hidden="true" />
                            {!notification.isRead && <span className="nb-dot" aria-hidden="true" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
