import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { formApi, guestApi } from "../services/index.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "./useAuth.js";
import { subscribeToPublicStatsUpdates } from "./publicStatsUpdates.js";

/** Loads and mutates the current user's forms with optimistic UI helpers. */
/** Solo carga cuando el usuario está autenticado: sin sesión todo permanece vacío. */
/* guestMode: escaparate de invitados (publicados de todos, sin sesión). */
export function useForms({ search = "", filter = "all", publicOnly = false, guestMode = false, includeArchived = false, enabled = true } = {}) {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { t } = useLanguage();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const inflightRef = useRef(null);
  const inflightKeyRef = useRef(null);

  /* Petición deduplicada por clave de parámetros: el doble montaje de
     StrictMode (solo desarrollo) y los avisos seguidos pedían lo mismo dos
     veces. `includeArchived` carga la lista completa una sola vez (activos
     y archivados, sin filtro de servidor) para que el panel filtre en
     cliente; búsqueda y pestaña dejan de viajar al servidor.
     `enabled=false` apaga la carga por completo (modo controlado por el
     padre, que ya posee la fuente). */
  const load = useCallback(({ silent = false } = {}) => {
    const key = JSON.stringify([search, filter, publicOnly, guestMode, includeArchived, enabled]);
    if (inflightRef.current && inflightKeyRef.current === key) return inflightRef.current;
    const run = (async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    // Escaparate: publicados de todos sin necesidad de sesión. El filtrado
    // por pestaña y buscador lo hace FilteredFormsList en cliente.
    if (guestMode) {
      if (!silent) setLoading(true);
      try {
        // Pasar el filtro de visibilidad al backend para que filtre en la BD
        const params = filter && filter !== "all" ? { visibility: filter } : {};
        const data = await guestApi.listForms(params);
        setForms(data.forms || data);
        setError(null);
      } catch (err) {
        if (!silent) setError(err.message);
      } finally {
        if (!silent) setLoading(false);
      }
      return;
    }
    // Requisito: sin autenticación no se carga ningún formulario, todo vacío.
    if (authLoading) {
      setLoading(true);
      return;
    }
    if (!isAuthenticated) {
      setForms([]);
      setError(null);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const data = publicOnly
        ? await formApi.listPublic({ search })
        : includeArchived
          ? await formApi.list({ includeArchived: "true" })
          : await formApi.list({ search, filter });
      setForms(data);
      setError(null);
    } catch (err) {
      // Si el backend responde 401, reseteamos a vacío en lugar de mostrar datos residuales
      if (err?.response?.status === 401 || err?.status === 401) {
        setForms([]);
      }
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
    })();
    inflightRef.current = run;
    inflightKeyRef.current = key;
    run.finally(() => {
      if (inflightRef.current === run) {
        inflightRef.current = null;
        inflightKeyRef.current = null;
      }
    });
    return run;
  }, [search, filter, publicOnly, guestMode, includeArchived, enabled, isAuthenticated, authLoading]);

  useEffect(() => {
    load();
  }, [load]);

  // El escaparate refresca en silencio al cambiar las métricas públicas.
  useEffect(() => {
    if (!guestMode || !enabled) return;
    return subscribeToPublicStatsUpdates(() => load({ silent: true }));
  }, [guestMode, enabled, load]);

  // Limpieza inmediata al cerrar sesión: evita mostrar datos residuales
  useEffect(() => {
    if (guestMode) return;
    if (!authLoading && !isAuthenticated) {
      setForms([]);
      setLoading(false);
      setError(null);
    }
  }, [isAuthenticated, authLoading, guestMode]);

  const remove = useCallback(async (id) => {
    if (!isAuthenticated || guestMode) return;
    setForms((prev) => prev.filter((f) => f._id !== id));
    try {
      await formApi.remove(id);
      toast.success(t("formDeleted"));
    } catch (err) {
      toast.error(err.message);
      load();
    }
  }, [load, isAuthenticated, guestMode, t]);

  const duplicate = useCallback(async (id) => {
    if (!isAuthenticated || guestMode) return;
    try {
      const copy = await formApi.duplicate(id);
      setForms((prev) => [copy, ...prev]);
      toast.success(t("formDuplicated"));
    } catch (err) {
      toast.error(err.message);
    }
  }, [isAuthenticated, guestMode, t]);

  const patch = useCallback(async (id, updates) => {
    if (!isAuthenticated || guestMode) return;
    setForms((prev) => prev.map((f) => (f._id === id ? { ...f, ...updates } : f)));
    try {
      await formApi.update(id, updates);
    } catch (err) {
      toast.error(err.message);
      load();
    }
  }, [load, isAuthenticated, guestMode, t]);

  return { forms, loading, error, reload: load, remove, duplicate, patch, setForms };
}
