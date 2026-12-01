import { TimeAgo } from "./TimeAgo.jsx";

/**
 * Badge premium con tiempo relativo ("3 hours ago" / "hace 3 horas").
 * Fondo del color primordial de la marca, texto blanco para que resalte,
 * borde sutil de marca y halo al hover. Respeta dark mode.
 */
export function TimeBadge({ date, className = "" }) {
  return (
    <span className={className}>
      <span
        className="inline-flex items-center gap-1 rounded-full border border-brand-500/30 bg-brand-500 text-white px-2 py-0.5 text-[10px] font-semibold tracking-tight transition-all duration-200 shadow-lg shadow-brand-500/25 dark:shadow-brand-900/20 hover:bg-brand-600 hover:border-brand-400 hover:shadow-brand-500/40 dark:hover:bg-brand-400"
      >
        <TimeAgo date={date} />
      </span>
    </span>
  );
}

export default TimeBadge;
