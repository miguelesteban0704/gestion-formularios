import bcrypt from "bcryptjs";
import crypto from "node:crypto";

/** Coste calibrado para login interactivo sin castigar el event-loop.
 *  bcryptjs es JS puro: a coste 12 la comparación tardaba ~0,5 s (medido en
 *  esta máquina) y dominaba el tiempo de acceso; a coste 10 son ~0,1 s. Los
 *  hashes ya guardados a 12 se migran solos al primer login tras el cambio
 *  (ver `needsRehash` y `localLogin`): comparar lee el coste del propio hash,
 *  así que bajar ROUNDS sin migrar no aceleraría a nadie. */
const ROUNDS = 10;

/** Coste embebido en un hash bcrypt (`$2b$12$…`); null si no es un hash. */
export function hashCost(hash) {
  const m = /^\$2[aby]\$(\d{2})\$/.exec(String(hash || ""));
  return m ? Number(m[1]) : null;
}

/** ¿El hash viene de un coste distinto al vigente? (migración transparente) */
export function needsRehash(hash) {
  const cost = hashCost(hash);
  return cost !== null && cost !== ROUNDS;
}

export async function hashPassword(plain) {
  if (!plain || String(plain).length < 8) {
    throw new Error("La contraseña debe tener al menos 8 caracteres");
  }
  return bcrypt.hash(String(plain), ROUNDS);
}

export async function verifyPassword(plain, hash) {
  if (!plain || !hash) return false;
  try {
    return await bcrypt.compare(String(plain), hash);
  } catch {
    return false;
  }
}

// Alfabeto sin caracteres ambiguos (0/O, 1/l/I) para contraseñas temporales que
// el usuario teclea a mano desde el correo.
const TEMP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/** Contraseña temporal aleatoria (mínimo 8, por defecto 12 caracteres). */
export function generateTempPassword(length = 12) {
  const size = Math.max(8, Number(length) || 12);
  let out = "";
  for (let i = 0; i < size; i += 1) {
    out += TEMP_ALPHABET[crypto.randomInt(TEMP_ALPHABET.length)];
  }
  return out;
}
