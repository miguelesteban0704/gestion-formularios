import { useId } from "react";
import { cn } from "../../lib/utils.js";
import { useTheme } from "../../hooks/useTheme.js";
import "./PrismBars.css";
import "./PrismBar.css";

const ACCENT_KEYS = new Set(["brand", "gold", "slate", "green", "amber", "pink", "violet"]);

const BUBBLES = [
  { r: 10, s: 2, d: 2.6, t: 0 },
  { r: 20, s: 3, d: 3.4, t: 0.9 },
  { r: 34, s: 2, d: 3.1, t: 1.7 },
  { r: 50, s: 2.5, d: 3.8, t: 0.4 },
];

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

const DEFAULT_HEIGHT = 14;
const MIN_HEIGHT = 8;

export default function PrismBar({ value = 0, accent = "brand", height = DEFAULT_HEIGHT, label = "Progreso" }) {
  const { isDark } = useTheme();

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const numValue = Number(value);
  const pct = Number.isFinite(numValue) ? clamp(numValue, 0, 100) : 0;
  const accentKey = ACCENT_KEYS.has(accent) ? accent : "brand";
  const h = Number.isFinite(height) ? Math.max(MIN_HEIGHT, height) : DEFAULT_HEIGHT;

  const width = `${pct}%`;

  return (
    <div
      className={cn("pb-root pb-bar fn-row w-full", `pb-accent-${accentKey}`, isDark ? "fn-dark" : "fn-light")}
      style={{ width: "100%", display: "block", minWidth: "100%" }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className="fn-tube w-full" style={{ display: "block", width: "100%", minWidth: "100%", height: `${h}px` }} aria-hidden="true">
        <span className="fn-caustic" style={{ width }} />
        <span className="fn-chan">
          <span className="fn-fluid" style={{ width }}>
            <svg className="fn-flow" viewBox="0 0 200 10" preserveAspectRatio="none">
              <defs>
                <linearGradient id={`${uid}-st`} x1="0" y1="0" x2="0.16" y2="0.35" spreadMethod="repeat">
                  <stop offset="0" stopColor="currentColor" stopOpacity="0" />
                  <stop offset="0.5" stopColor="currentColor" stopOpacity="0.55" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
                <filter id={`${uid}-tb`} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
                  <feTurbulence type="fractalNoise" baseFrequency="0.012 0.09" numOctaves="2" seed={3} result="n" />
                  <feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" />
                </filter>
              </defs>
              <rect width="200" height="10" fill={`url(#${uid}-st)`} filter={`url(#${uid}-tb)`} />
            </svg>
            <span className="fn-sweep" />
            <span className="fn-core" />
            <span className="fn-spec" />
            <span className="fn-depth" />
            {BUBBLES.map((b, i) => (
              <span
                key={i}
                className="fn-bubble"
                style={{ "--r": `${b.r}px`, "--s": `${b.s}px`, "--d": `${b.d}s`, "--t": `${b.t}s` }}
              />
            ))}
            <span className="fn-meniscus" />
          </span>
        </span>
        <span className="fn-front">
          <span className="fn-glint" />
        </span>
      </div>
    </div>
  );
}