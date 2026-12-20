/**
 * Transición de tema "Eclipse": el tema nuevo se abre en círculo desde el
 * ThemeToggle y su borde es un ANILLO DE LUZ que viaja por la pantalla; nace
 * con un destello en el interruptor. El color de la luz depende del destino:
 * índigo/lavanda al ir a oscuro, ámbar/crema al ir a claro.
 *
 * Por qué es barata (View Transitions API):
 *  - Una captura de la página vieja y otra de la nueva, animadas como texturas
 *    de GPU: el DOM real no se repinta durante la animación.
 *  - La página solo se recorta con `clip-path` (sin fundidos ni mezcla de
 *    capas: eso partía la página en el intento anterior).
 *  - El anillo es un único elemento fijo con `view-transition-name`, que se
 *    dibuja con un gradiente radial y vive solo lo que dura la animación.
 *  - `theme-switching` (index.css) apaga las transiciones de elemento hasta que
 *    el navegador ha capturado el estado nuevo, para que la captura sea limpia.
 *
 * Sin soporte (Firefox < 144, Safari < 18) o con `prefers-reduced-motion`, el
 * cambio es el de siempre: instantáneo, de un solo repintado.
 */

const DURATION = 1300; // ms
const EASING = "cubic-bezier(0.45, 0.05, 0.25, 1)"; // arranque suave, aterrizaje largo
const TAIL = 110; // px extra de radio para que el halo del anillo salga por completo

let active = null; // transición en curso (para poder cortarla si el usuario insiste)
let ring = null; // elemento del anillo en curso

function canAnimate() {
  if (typeof document === "undefined" || typeof document.startViewTransition !== "function") return false;
  if (document.visibilityState === "hidden") return false;
  try {
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Acepta {x, y}, un evento (clientX/clientY) o nada → centro de la pantalla. */
function resolveOrigin(origin) {
  const x = origin?.x ?? origin?.clientX;
  const y = origin?.y ?? origin?.clientY;
  return {
    x: Number.isFinite(x) ? x : window.innerWidth / 2,
    y: Number.isFinite(y) ? y : window.innerHeight / 2,
  };
}

let registered = false;
/** `--tr-r` debe ser una propiedad registrada para poder interpolarse. */
function registerProps() {
  if (registered) return;
  registered = true;
  try {
    CSS.registerProperty({ name: "--tr-r", syntax: "<length>", inherits: false, initialValue: "0px" });
  } catch {
    /* ya registrada (p. ej. por el @property de index.css) o sin soporte */
  }
}

function cleanup(root) {
  root.classList.remove("theme-vt", "theme-switching");
  ring?.remove();
  ring = null;
}

/**
 * Ejecuta `apply` (que voltea `.dark` y el estado de React de forma síncrona)
 * dentro de la transición. Si no se puede animar, simplemente lo ejecuta.
 * `toDark` (opcional) elige el color de la luz del anillo.
 */
export function runThemeTransition(apply, origin, toDark) {
  const root = document.documentElement;

  if (!canAnimate()) {
    apply();
    return;
  }

  active?.skipTransition?.();
  ring?.remove();
  ring = null;
  registerProps();

  const { x, y } = resolveOrigin(origin);
  // Radio hasta la esquina más lejana (+ cola del halo): cubre toda la página.
  const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + TAIL;

  // Equipos con poca CPU/RAM: se omite el anillo (lo único que repinta por frame).
  const lite = (navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2;

  root.classList.add("theme-switching", "theme-vt");

  let vt;
  try {
    vt = document.startViewTransition(() => {
      apply();
      if (lite) return; // equipos modestos: solo el recorte circular, sin anillo
      // El anillo existe solo en el estado NUEVO: así no aparece en la captura vieja.
      const el = document.createElement("div");
      el.className = "theme-ring";
      el.setAttribute("aria-hidden", "true");
      el.dataset.to = toDark ? "dark" : "light";
      el.style.setProperty("--tr-x", `${x}px`);
      el.style.setProperty("--tr-y", `${y}px`);
      root.appendChild(el);
      ring = el;
    });
  } catch {
    cleanup(root);
    apply();
    return;
  }
  active = vt;

  vt.ready
    .then(() => {
      const timing = { duration: DURATION, easing: EASING, fill: "both" };
      // El círculo y el anillo comparten radio, duración y curva: van pegados.
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { ...timing, pseudoElement: "::view-transition-new(root)" }
      );
      ring?.animate({ "--tr-r": ["0px", `${end}px`] }, timing);
    })
    .catch(() => {
      /* transición saltada o interrumpida: el estado final ya se aplicó */
    });

  vt.finished.finally(() => {
    // Si otra transición tomó el relevo, ella se encarga de limpiar.
    if (active !== vt) return;
    active = null;
    cleanup(root);
  });
}
