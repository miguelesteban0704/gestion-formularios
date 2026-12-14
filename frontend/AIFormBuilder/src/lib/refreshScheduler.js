/**
 * Programador de refresco con trailing: la primera llamada ejecuta ya; las
 * que llegan dentro de la ventana se agrupan y disparan UNA ejecución final
 * al expirar. El throttle simple anterior descartaba la última ráfaga (el
 * aviso de la respuesta más reciente se perdía si llegaba <900 ms tras la
 * anterior). `dispose()` cancela lo pendiente.
 */
export function createRefreshScheduler(fn, windowMs = 900) {
  let timer = null;
  let disposed = false;
  const run = () => {
    timer = null;
    if (!disposed) fn();
  };
  return {
    trigger() {
      if (disposed) return;
      if (timer) return; // ya hay trailing programado para esta ráfaga
      fn();
      timer = setTimeout(run, windowMs);
    },
    dispose() {
      disposed = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
