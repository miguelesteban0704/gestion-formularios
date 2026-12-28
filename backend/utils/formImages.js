import { ApiError } from "./ApiError.js";

export const FORM_IMAGE_PREFIX = "/form-images/";
export const MAX_FORM_IMAGE_BYTES = 8 * 1024 * 1024;

/* Extensiones de reserva para los `image/*` que no están en el mapa.
   Se guardan siempre bajo el nombre `<id de formulario>/<id de bloque>.<ext>`,
   así que el cliente nunca decide dónde se escribe: como mucho elige una de
   estas cuatro, y todas son inertes. */
const EXT_POR_DEFECTO = [".img", ".bin", ".dat", ".raw"];

/* Extensión -> la que realmente se escribe en disco, decidida por el SERVIDOR a
   partir del `mimetype` y no del nombre original (un `foto.svg.html` no decide
   nada). El `Content-Type` servido sale de la extensión, así que mandan los dos. */
const EXT_POR_MIME = new Map(
  Object.entries({
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/pjpeg": ".jpg",
    "image/png": ".png",
    "image/x-png": ".png",
    "image/apng": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "image/svg+xml": ".svg",
    "image/avif": ".avif",
    "image/bmp": ".bmp",
    "image/x-ms-bmp": ".bmp",
    "image/tiff": ".tiff",
    "image/heic": ".heic",
    "image/heif": ".heif",
    "image/x-icon": ".ico",
    "image/vnd.microsoft.icon": ".ico",
  }),
);

function safeExtension(derived) {
  const cleaned = String(derived || "").replace(/[^a-z0-9]/gi, "");
  if (!cleaned) return EXT_POR_DEFECTO[0];
  return `.${cleaned.slice(0, 10).toLowerCase()}`;
}

/**
 * Decide la extensión del archivo a partir de lo que declara el navegador.
 * Se acepta CUALQUIER `image/*`; un PDF o un .exe se rechazan.
 */
export function extensionFor(mimetype) {
  const type = String(mimetype || "").split(";")[0].trim().toLowerCase();
  if (!type.startsWith("image/")) return null;
  if (EXT_POR_MIME.has(type)) return EXT_POR_MIME.get(type);
  return safeExtension(type.slice("image/".length));
}

/**
 * Una URL `blob:` solo vive en la pestaña que la creó: al cerrar sesión o abrir
 * el borrador en otro navegador el <img> queda roto. Se descarta en lectura y
 * en escritura para que el bloque muestre su placeholder y se pueda resubir.
 */
export function isEphemeralImageUrl(url) {
  return /^\s*blob:/i.test(String(url || ""));
}

export function sanitizeQuestionContents(questions) {
  if (!Array.isArray(questions)) return questions;
  return questions.map((q) =>
    q && typeof q === "object" && isEphemeralImageUrl(q.content)
      ? { ...q, content: "" }
      : q,
  );
}

export function safeImageSegment(id) {
  const cleaned = String(id || "").replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 64);
}

export function formImageUrl(formId, questionId, ext, version = Date.now()) {
  const segment = safeImageSegment(questionId);
  if (!segment || !/^\.[a-z0-9]+$/.test(String(ext || ""))) {
    throw ApiError.badRequest("Identificador de bloque de imagen inválido.");
  }
  return `${FORM_IMAGE_PREFIX}${formId}/${segment}${ext}?v=${version}`;
}

/** Parsea una URL propia `/form-images/<formId>/<archivo>` sin permitir traversal. */
export function parseFormImageUrl(url) {
  const match = String(url || "").match(
    /^\/form-images\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([a-zA-Z0-9_-]+\.[a-z0-9]+)(?:\?v=\d+)?$/i,
  );
  return match ? { formId: match[1], filename: match[2] } : null;
}

export function referencedFormImageFilenames(questions, formId) {
  const filenames = new Set();
  for (const q of Array.isArray(questions) ? questions : []) {
    if (typeof q?.content !== "string") continue;
    const parsed = parseFormImageUrl(q.content);
    if (parsed && parsed.formId.toLowerCase() === String(formId).toLowerCase()) {
      filenames.add(parsed.filename);
    }
  }
  return filenames;
}

export function rewriteFormImageFormId(questions, fromFormId, toFormId) {
  if (!Array.isArray(questions)) return questions;
  let changed = false;
  const rewritten = questions.map((q) => {
    if (typeof q?.content !== "string") return q;
    const parsed = parseFormImageUrl(q.content);
    if (!parsed || parsed.formId.toLowerCase() !== String(fromFormId).toLowerCase()) return q;
    changed = true;
    return {
      ...q,
      content: q.content.replace(
        `${FORM_IMAGE_PREFIX}${parsed.formId}/`,
        `${FORM_IMAGE_PREFIX}${toFormId}/`,
      ),
    };
  });
  return changed ? rewritten : questions;
}
