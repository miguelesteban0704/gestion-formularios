/**
 * Decisión pura del tilt de `card-surface`, separada del gestor de eventos
 * para poder probarla sin montar el DOM.
 *
 * La inclinación usa `perspective(900px)`. En una tarjeta muy alta (p. ej. el
 * historial de dispositivos con cientos de sesiones) una rotación de ±3° mueve
 * el bounding rect miles de píxeles y el hover entra y sale sin parar. Por
 * encima de `MAX_TILT_HEIGHT` no se activa el tilt (ni la perspectiva): el halo
 * y la elevación siguen al cursor exactamente igual.
 */

export const MAX_TILT_HEIGHT = 900;

const clampTilt = (value) => Math.max(-3, Math.min(3, value));

export function spotlightTiltFor(rect, x, y) {
  if (!(rect.width > 0) || !(rect.height > 0) || rect.height > MAX_TILT_HEIGHT) {
    return { tilt: false, rx: 0, ry: 0 };
  }
  return {
    tilt: true,
    rx: clampTilt(-((y - rect.height / 2) / (rect.height / 2)) * 3),
    ry: clampTilt(((x - rect.width / 2) / (rect.width / 2)) * 3),
  };
}
