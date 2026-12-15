/**
 * Usuario (username) derivado de un correo.
 *
 * El campo de acceso acepta correo O usuario, pero una cuenta creada sin
 * username nacía con `username = NULL` y su usuario simplemente no existía:
 * solo servía el correo. Para que toda cuenta local tenga usuario desde el
 * primer momento, cuando el alta no trae uno explícito se deriva del correo
 * (la parte local, saneada al patrón `[a-z0-9._-]`, 3-32 caracteres) y se
 * le añade un sufijo numérico si ya estuviera ocupado por otra cuenta.
 */

/** Base saneada del usuario a partir del correo (sin garantizar unicidad). */
export function deriveUsernameBase(email) {
  const local = String(email || "").split("@")[0].toLowerCase();
  const cleaned = local
    .replace(/[^a-z0-9._-]+/g, ".")
    .replace(/\.{2,}/g, ".")
    .replace(/^[._-]+|[._-]+$/g, "");
  const base = (cleaned || "usuario").slice(0, 32).replace(/[._-]+$/, "");
  const usable = base || "usuario";
  return usable.length >= 3 ? usable : usable.padEnd(3, "1");
}

/** Primer candidato libre entre `base`, `base1`, `base2`, … (máx. 32 chars). */
export async function uniqueUsernameCandidate(base, isTaken) {
  if (!(await isTaken(base))) return base;
  for (let n = 1; n <= 999; n += 1) {
    const suffix = String(n);
    const candidate = `${base.slice(0, 32 - suffix.length)}${suffix}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  return `${base.slice(0, 24)}${Date.now().toString(36)}`.slice(0, 32);
}
