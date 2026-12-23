const SENSITIVE_KEY_PARTS = [
  "password",
  "passhash",
  "credential",
  "secret",
  "token",
  "authorization",
  "cookie",
  "hash",
];

function isSensitiveKey(key) {
  const normalized = String(key).replace(/[^a-z]/gi, "").toLowerCase();
  return SENSITIVE_KEY_PARTS.some((part) => normalized.includes(part));
}

export function sanitizeAuditDetails(value) {
  if (Array.isArray(value)) return value.map(sanitizeAuditDetails);
  if (!value || typeof value !== "object") return value;

  const sanitized = {};
  for (const [key, item] of Object.entries(value)) {
    if (!isSensitiveKey(key)) sanitized[key] = sanitizeAuditDetails(item);
  }
  return sanitized;
}
