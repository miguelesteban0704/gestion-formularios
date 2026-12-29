import { isEntityAdmin } from "./roles.js";
import { MANAGED_ACCENT } from "./accent.js";

/**
 * Color único del fondo translúcido de los KPI de estadísticas generales
 * (`InsightKpiGrid`, compartido por Insights del super_admin y EntityStats del
 * gestor de entidad):
 * - super_admin (y resto): el acento guardado en Configuración/Apariencia, que
 *   `PreferencesSync` aplica en vivo en `--color-brand-500`.
 * - entity_admin: el azul primordial de la casa (`MANAGED_ACCENT`, #001adb).
 */
export function insightKpiTint(user) {
  return isEntityAdmin(user) ? MANAGED_ACCENT : "var(--color-brand-500)";
}
