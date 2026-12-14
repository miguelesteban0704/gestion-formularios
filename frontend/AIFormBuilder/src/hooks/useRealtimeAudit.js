import { useEffect, useRef, useCallback } from "react";
import { getToken } from "../lib/api.js";

/**
 * Hook para suscribirse a eventos SSE de auditoría en tiempo real.
 * Solo para super_admin. Al recibir `audit_created`, vuelve a cargar los logs
 * filtrando acciones de sistema (auth.*) si procede.
 */
export function useRealtimeAudit({ onAuditCreated, enabled = true, filterSystemActions = true }) {
  const esRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const isMountedRef = useRef(true);
  const connectRef = useRef(null);

  const connect = useCallback(() => {
    if (!enabled || !isMountedRef.current) return;

    const token = getToken();
    if (!token) {
      console.warn("[Audit SSE] No token available");
      return;
    }

    // Reconectar de verdad: cerrar la conexión anterior antes de abrir la
    // nueva (antes se abrían fuentes duplicadas sin cerrar la previa, y el
    // botón parecía no hacer nada porque ninguna recargaba los datos).
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    const url = `/api/events/audit?token=${encodeURIComponent(token)}`;
    console.log("[Audit SSE] Connecting to:", url);
    const es = new EventSource(url);
    esRef.current = es;

    es.onopen = () => {
      console.log("[Audit SSE] Connected successfully");
    };

    const handleAuditEvent = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log("[Audit SSE] Received:", data);
        if (filterSystemActions && String(data.action || "").startsWith("auth.")) {
          return;
        }
        onAuditCreated?.(data);
      } catch (err) {
        console.warn("[Audit SSE] Parse error:", err, event.data);
      }
    };

    // Escuchar evento nombrado "audit_created" (backend envía: event: audit_created)
    es.addEventListener("audit_created", handleAuditEvent);
    // Fallback para eventos sin nombre por compatibilidad
    es.onmessage = handleAuditEvent;

    es.onerror = (err) => {
      console.warn("[Audit SSE] Error, reconnecting...", err);
      es.close();
      esRef.current = null;
      if (isMountedRef.current && enabled) {
        reconnectTimeoutRef.current = setTimeout(() => connectRef.current?.(), 3000);
      }
    };
  }, [enabled, filterSystemActions, onAuditCreated]);

  // Actualizar ref al cambiar connect para evitar warning de uso durante inicialización
  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    isMountedRef.current = true;
    connect();

    return () => {
      isMountedRef.current = false;
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, [connect]);

  // Exponer función para forzar reconexión
  return { reconnect: connect };
}