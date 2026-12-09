/* Filtro de la bitácora de auditoría: construye el WHERE (sin LIMIT/OFFSET)
   de `listAuditLogs` como datos puros, para poder probarlo sin base de datos.
   - `group` (user, entity, access_url, …) filtra por PREFIJO de acción
     (`user.` → user.create, user.update, …) con `starts_with`, nunca con
     LIKE: el `_` de `access_url` es comodín en LIKE y casaría de más.
   - `action` conserva el contrato histórico: si termina en `.` también es
     prefijo (lo que enviaba el frontend antes de existir `group`); sin el
     punto, igualdad exacta sobre una acción concreta (`user.create`).
   - `actorId` sigue siendo igualdad exacta. Todo va parametrizado. */

const GROUP_RE = /^[a-z_][a-z0-9_]*$/;

/** Grupo válido ya normalizado («user», «access_url») o "" si no vale. Acepta el punto final heredado («user.»). */
export function normalizeAuditGroup(group) {
  const raw = String(group || "").trim().toLowerCase();
  const bare = raw.endsWith(".") ? raw.slice(0, -1) : raw;
  return GROUP_RE.test(bare) ? bare : "";
}

export function buildAuditWhere({ actorId = "", action = "", group = "" } = {}) {
  const where = [];
  const params = [];
  const add = (template, value) => {
    params.push(value);
    where.push(template.replace("$n", `$${params.length}`));
  };

  const actor = String(actorId || "").trim();
  if (actor) add("l.actor_id = $n", actor);

  const cleanGroup = normalizeAuditGroup(group);
  if (cleanGroup) add("starts_with(l.action, $n)", `${cleanGroup}.`);

  const cleanAction = String(action || "").trim();
  if (cleanAction.endsWith(".")) {
    // Prefijo heredado: el frontend antiguo pedía `action=user.` esperando
    // todas las `user.*`; como igualdad exacta no casaba ninguna fila.
    add("starts_with(l.action, $n)", cleanAction);
  } else if (cleanAction) {
    add("l.action = $n", cleanAction);
  }

  return { where, params };
}
