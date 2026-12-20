import { createHash } from "node:crypto";

export function hashPasswordResetToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}
