import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowUpRight,
  Award,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Flame,
  Layers,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Waves,
  Hexagon,
  Radar,
} from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { cn } from "../../lib/utils.js";
import { usePublicInsights } from "../../hooks/usePublicInsights.js";

/* ═══════════════════════════════════════════════════════════════════════════
   HOME HERO SECTION — Diseño premium optimizado
   Sin terminal, sin orbe morphing pesado, sin contadores binarios
   ═══════════════════════════════════════════════════════════════════════════ */

/** Contador numérico con interpolación física suave.
 *  Escribe el número directo en el nodo (`textContent`): antes vivía en
 *  estado de React y cada frame del tween re-renderizaba todo el hero. */
function CountUp({ end = 0, duration = 1800, className, suffix = "", prefix = "", decimals = 0 }) {
  const numRef = useRef(null);
  useEffect(() => {
    const node = numRef.current;
    if (!node) return;
    const format = (value) =>
      (decimals > 0 ? Number(value.toFixed(decimals)) : Math.floor(value)).toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.textContent = format(end);
      return;
    }
    let startTime;
    let animationFrame;
    const animate = (timestamp) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      node.textContent = format(eased * end);
      if (progress < 1) animationFrame = requestAnimationFrame(animate);
    };
    node.textContent = format(0);
    animationFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrame);
  }, [end, duration, decimals]);
  return (
    <span className={className}>
      {prefix}
      <span ref={numRef}>0</span>
      {suffix}
    </span>
  );
}

/** Canvas: Grid cibernético 3D en perspectiva + partículas reactivas.
 *  Dos capas para no repintar lo estático en cada frame:
 *   - la rejilla (perspectiva + horizonte) se prerenderiza UNA vez en un
 *     canvas oculto y por frame solo se copia con `drawImage` (se repinta al
 *     redimensionar o al cambiar de tema);
 *   - el resplandor de cada partícula es un sprite radial pre-renderizado
 *     (antes: un degradado nuevo por partícula y por frame, para siempre).
 *  El bucle se pausa fuera de pantalla (IntersectionObserver) y con
 *  `prefers-reduced-motion` se dibuja un solo frame. */
function CyberGridCanvas() {
  const canvasRef = useRef(null);
  const mouseRef = useRef({ x: -1000, y: -1000 });
  const visibleRef = useRef(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // DPR limitado para mejor rendimiento
    let width = canvas.offsetWidth;
    let height = canvas.offsetHeight;

    // Sprites de resplandor (uno por tono y tema), creados una sola vez.
    const makeSprite = (hue, dark) => {
      const sprite = document.createElement("canvas");
      const S = 64;
      sprite.width = S;
      sprite.height = S;
      const sctx = sprite.getContext("2d");
      const grad = sctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      if (dark) {
        grad.addColorStop(0, `hsla(${hue}, 90%, 70%, 0.7)`);
        grad.addColorStop(0.5, `hsla(${hue}, 90%, 60%, 0.15)`);
        grad.addColorStop(1, `hsla(${hue}, 90%, 50%, 0)`);
      } else {
        grad.addColorStop(0, `hsla(${hue}, 80%, 40%, 0.6)`);
        grad.addColorStop(0.5, `hsla(${hue}, 80%, 40%, 0.12)`);
        grad.addColorStop(1, `hsla(${hue}, 80%, 40%, 0)`);
      }
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, S, S);
      return sprite;
    };
    const spriteHues = [190, 210, 230, 250];
    const spritesLight = spriteHues.map((h) => makeSprite(h, false));
    const spritesDark = spriteHues.map((h) => makeSprite(h, true));

    // Rejilla estática prerenderizada (solo se rehace al redimensionar o
    // al cambiar de tema, porque sus colores dependen de `dark`).
    const gridLayer = document.createElement("canvas");
    const renderGridLayer = (dark) => {
      gridLayer.width = Math.max(1, Math.round(width * dpr));
      gridLayer.height = Math.max(1, Math.round(height * dpr));
      const g = gridLayer.getContext("2d");
      if (!g) return;
      g.scale(dpr, dpr);

      const gridColor = dark ? "rgba(59, 130, 246, 0.15)" : "rgba(0, 48, 135, 0.1)";
      const horizonY = height * 0.35;
      const gridLines = 20;
      const vanishX = width / 2;

      g.strokeStyle = gridColor;
      g.lineWidth = 0.8;
      for (let i = -gridLines; i <= gridLines; i++) {
        const t = i / gridLines;
        const bottomX = vanishX + t * width * 1.2;
        const topX = vanishX + t * width * 0.15;
        g.beginPath();
        g.moveTo(bottomX, height);
        g.lineTo(topX, horizonY);
        g.stroke();
      }

      const hLines = 14;
      for (let i = 0; i < hLines; i++) {
        const progress = i / hLines;
        const y = horizonY + Math.pow(progress, 1.8) * (height - horizonY);
        const spread = 0.15 + progress * 1.05;
        const leftX = vanishX - (width / 2) * spread;
        const rightX = vanishX + (width / 2) * spread;
        const alpha = 0.06 + progress * 0.12;
        g.strokeStyle = dark
          ? `rgba(59, 130, 246, ${alpha})`
          : `rgba(0, 48, 135, ${alpha * 0.8})`;
        g.beginPath();
        g.moveTo(leftX, y);
        g.lineTo(rightX, y);
        g.stroke();
      }

      // Línea del horizonte brillante (degradado creado una sola vez aquí)
      const horizonGrad = g.createLinearGradient(0, horizonY, width, horizonY);
      horizonGrad.addColorStop(0, "rgba(59, 130, 246, 0)");
      horizonGrad.addColorStop(0.5, dark ? "rgba(59, 130, 246, 0.4)" : "rgba(0, 48, 135, 0.3)");
      horizonGrad.addColorStop(1, "rgba(59, 130, 246, 0)");
      g.strokeStyle = horizonGrad;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, horizonY);
      g.lineTo(width, horizonY);
      g.stroke();
    };

    // Menos partículas para mejor rendimiento
    const particleCount = Math.min(35, Math.floor((width * height) / 45000));
    const particles = Array.from({ length: particleCount }, (_, i) => {
      const hue = spriteHues[i % spriteHues.length] + (Math.random() * 16 - 8);
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        r: Math.random() * 1.5 + 0.5,
        si: i % spriteHues.length,
        coreDark: `hsla(${hue}, 90%, 85%, 0.9)`,
        coreLight: `hsla(${hue}, 80%, 30%, 0.85)`,
        pulse: Math.random() * Math.PI * 2,
      };
    });

    const handleResize = () => {
      width = canvas.offsetWidth;
      height = canvas.offsetHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderGridLayer(document.documentElement.classList.contains("dark"));
    };
    // El puntero se aplica como máximo una vez por frame (rAF): sin medir el
    // rect en cada `mousemove`. Se escucha en el contenedor porque el canvas
    // lleva `pointer-events-none` (los eventos nunca le llegaban).
    const host = canvas.parentElement || canvas;
    let mouseFrame = null;
    let pendingPoint = null;
    const handleMouseMove = (e) => {
      pendingPoint = { x: e.clientX, y: e.clientY };
      if (mouseFrame !== null) return;
      mouseFrame = requestAnimationFrame(() => {
        mouseFrame = null;
        if (!pendingPoint) return;
        const rect = canvas.getBoundingClientRect();
        mouseRef.current = { x: pendingPoint.x - rect.left, y: pendingPoint.y - rect.top };
      });
    };
    const handleMouseLeave = () => {
      mouseRef.current = { x: -1000, y: -1000 };
    };

    window.addEventListener("resize", handleResize);
    host.addEventListener("mousemove", handleMouseMove);
    host.addEventListener("mouseleave", handleMouseLeave);

    let lastDark = document.documentElement.classList.contains("dark");
    const drawFrame = () => {
      const isDark = document.documentElement.classList.contains("dark");
      if (isDark !== lastDark) {
        lastDark = isDark;
        renderGridLayer(isDark);
      }
      ctx.clearRect(0, 0, width, height);
      // La rejilla ya viene dibujada de la capa prerenderizada: copiarla.
      ctx.drawImage(gridLayer, 0, 0, width, height);
      const sprites = isDark ? spritesDark : spritesLight;

      // === PARTÍCULAS REACTIVAS ===
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.pulse += 0.02;
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;

        const dx = mouseRef.current.x - p.x;
        const dy = mouseRef.current.y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 140) {
          const force = (140 - dist) / 140;
          p.vx += (dx / dist) * force * 0.015;
          p.vy += (dy / dist) * force * 0.015;
        }
        p.vx *= 0.985;
        p.vy *= 0.985;

        const pulseSize = Math.sin(p.pulse) * 0.3 + 1;
        const r = p.r * pulseSize;
        // Resplandor desde el sprite pre-renderizado (sin degradados por frame).
        const spriteSize = r * 7;
        ctx.drawImage(sprites[p.si], p.x - spriteSize / 2, p.y - spriteSize / 2, spriteSize, spriteSize);

        ctx.fillStyle = isDark ? p.coreDark : p.coreLight;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Conexiones entre partículas cercanas
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i];
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 110) {
            const opacity = (1 - dist / 110) * (isDark ? 0.2 : 0.12);
            ctx.strokeStyle = isDark
              ? `rgba(96, 165, 250, ${opacity})`
              : `rgba(0, 48, 135, ${opacity})`;
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

    };
    handleResize();

    // Fuera de pantalla el bucle sigue vivo pero no dibuja (y el navegador
    // puede dormir el rAF); con movimiento reducido, un solo frame quieto.
    const observer = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry.isIntersecting;
      },
      { threshold: 0 },
    );
    observer.observe(canvas);

    let raf = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      drawFrame();
    } else {
      const loop = () => {
        raf = requestAnimationFrame(loop);
        if (visibleRef.current) drawFrame();
      };
      raf = requestAnimationFrame(loop);
    }

    return () => {
      observer.disconnect();
      if (raf !== null) cancelAnimationFrame(raf);
      if (mouseFrame !== null) cancelAnimationFrame(mouseFrame);
      window.removeEventListener("resize", handleResize);
      host.removeEventListener("mousemove", handleMouseMove);
      host.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}

/**
 * Emblema estático de participación acumulada.
 *
 * Medallón formado por anillos segmentados, marcas precisas y un disco
 * central. Sustituye al antiguo radar giratorio: conserva el carácter
 * tecnológico del panel sin barridos, pulsos ni trabajo continuo de
 * animación.
 */
function AccumulatedParticipationEmblem({ size = 90 }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative shrink-0 select-none"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 96 96" className="h-full w-full overflow-visible">
        <defs>
          <radialGradient id="accumulated-emblem-bg" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="rgba(255, 255, 255, 0.52)" />
            <stop offset="42%" stopColor="rgba(219, 234, 254, 0.24)" />
            <stop offset="100%" stopColor="rgba(59, 130, 246, 0.04)" />
          </radialGradient>
          <linearGradient id="accumulated-emblem-arc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#003087" />
            <stop offset="55%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#B00828" />
          </linearGradient>
        </defs>

        {/* Superficie principal y filo exterior */}
        <circle cx="48" cy="48" r="45" fill="url(#accumulated-emblem-bg)" />
        <circle cx="48" cy="48" r="45" fill="none" stroke="rgba(59, 130, 246, 0.32)" strokeWidth="1" />
        <circle cx="48" cy="48" r="40.5" fill="none" stroke="rgba(100, 116, 139, 0.22)" strokeWidth="1" strokeDasharray="0.5 5" strokeLinecap="round" />

        {/* Marcas horarias del instrumento */}
        {Array.from({ length: 12 }, (_, index) => (
          <line
            key={index}
            x1="48"
            y1="5.5"
            x2="48"
            y2={index % 3 === 0 ? "10" : "8.5"}
            stroke={index % 3 === 0 ? "rgba(0, 48, 135, 0.42)" : "rgba(100, 116, 139, 0.3)"}
            strokeWidth={index % 3 === 0 ? "1.4" : "1"}
            strokeLinecap="round"
            transform={`rotate(${index * 30} 48 48)`}
          />
        ))}

        {/* Arcos segmentados: lectura institucional y premium del acumulado */}
        <g transform="rotate(-90 48 48)">
          <circle
            cx="48"
            cy="48"
            r="33"
            fill="none"
            stroke="url(#accumulated-emblem-arc)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="132 76"
          />
          <circle
            cx="48"
            cy="48"
            r="33"
            fill="none"
            stroke="#B00828"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="34 174"
            strokeDashoffset="-142"
            opacity="0.82"
          />
          <circle
            cx="48"
            cy="48"
            r="33"
            fill="none"
            stroke="rgba(148, 163, 184, 0.28)"
            strokeWidth="3.5"
            strokeDasharray="1 207"
            strokeDashoffset="-128"
          />
        </g>

        {/* Disco interior y puntos de referencia fijos */}
        <circle cx="48" cy="48" r="24" fill="rgba(148, 163, 184, 0.16)" stroke="rgba(148, 163, 184, 0.32)" strokeWidth="1" />
        <circle cx="29" cy="31" r="2" fill="#10b981" stroke="rgba(255, 255, 255, 0.9)" strokeWidth="1" />
        <circle cx="69" cy="38" r="2" fill="#B00828" stroke="rgba(255, 255, 255, 0.9)" strokeWidth="1" />
        <circle cx="61" cy="72" r="2" fill="#3b82f6" stroke="rgba(255, 255, 255, 0.9)" strokeWidth="1" />
      </svg>

      {/* Núcleo central: respuesta validada */}
      <div className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-gradient-to-br from-white/95 via-white/75 to-blue-100/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_20px_-8px_rgba(0,48,135,0.35)] dark:border-white/15 dark:from-white/[0.14] dark:via-white/[0.07] dark:to-blue-500/10 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_24px_-10px_rgba(0,0,0,0.65)]">
        <ClipboardCheck className="h-5 w-5 text-[#003087] dark:text-blue-300" strokeWidth={2.2} />
      </div>

      {/* Brillo superior fijo, sin filtros costosos */}
      <div className="absolute left-[18%] top-[7%] h-5 w-14 rounded-full bg-white/45 blur-[3px] dark:bg-white/10" />
    </div>
  );
}

/** Gráfico holográfico con efecto de brillo */
function HolographicWaveChart({ data = [], id = "holo-wave" }) {
  if (!data || data.length < 2) return null;
  const width = 320;
  const height = 90;
  const padY = 14;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const points = data.map((val, idx) => ({
    x: (idx / (data.length - 1)) * width,
    y: height - padY - ((val - min) / range) * (height - padY * 2),
  }));
  let pathD = `M ${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const ctrlX = (curr.x + next.x) / 2;
    pathD += `C ${ctrlX},${curr.y} ${ctrlX},${next.y} ${next.x},${next.y}`;
  }
  const areaD = `${pathD} L ${width},${height} L 0,${height} Z`;
  const last = points[points.length - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#B00828" stopOpacity="0.5" />
          <stop offset="40%" stopColor="#3b82f6" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#003087" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#003087" />
          <stop offset="50%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#B00828" />
        </linearGradient>
        <filter id={`${id}-glow`}>
          <feGaussianBlur stdDeviation="2.5" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {[0.25, 0.5, 0.75].map((t) => (
        <line key={t} x1="0" y1={height * t} x2={width} y2={height * t} stroke="currentColor" strokeOpacity="0.05" strokeDasharray="2 4" />
      ))}
      <path d={areaD} fill={`url(#${id})`} />
      <path
        d={pathD}
        fill="none"
        stroke={`url(#${id}-stroke)`}
        strokeWidth="2.5"
        strokeLinecap="round"
        filter={`url(#${id}-glow)`}
        pathLength={1}
        className="home-wave-draw"
      />
      <circle cx={last.x} cy={last.y} r="10" fill="#B00828" fillOpacity="0.15" className="home-wave-pulse" />
      <circle cx={last.x} cy={last.y} r="4" fill="#B00828" stroke="#ffffff" strokeWidth="1.5" />
    </svg>
  );
}

/** Tarjeta Spotlight con efecto 3D tilt.
 *  Sin librería de animación: el puntero se aplica como máximo una vez por
 *  frame (rAF) y escribe variables/transform directos en el DOM, igual que
 *  `FormCard`. La entrada es CSS (`home-enter`) sobre la raíz; el tilt va en
 *  un elemento interior para no pelearse con esa animación. */
function SpotlightCard({ children, className, delay = 0, tilt = true }) {
  const cardRef = useRef(null);
  const tiltRef = useRef(null);
  const pointerFrameRef = useRef(null);
  const pointerPointRef = useRef(null);

  function handleMouseMove(event) {
    const el = cardRef.current;
    if (!el) return;
    pointerPointRef.current = { x: event.clientX, y: event.clientY };
    if (pointerFrameRef.current !== null) return;
    pointerFrameRef.current = requestAnimationFrame(() => {
      pointerFrameRef.current = null;
      const point = pointerPointRef.current;
      const target = cardRef.current;
      if (!point || !target) return;
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = point.x - rect.left;
      const y = point.y - rect.top;
      target.style.setProperty("--spot-x", `${x}px`);
      target.style.setProperty("--spot-y", `${y}px`);
      if (tilt && tiltRef.current) {
        const rx = -((y - rect.height / 2) / (rect.height / 2)) * 3;
        const ry = ((x - rect.width / 2) / (rect.width / 2)) * 3;
        tiltRef.current.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      }
    });
  }
  function handleMouseLeave() {
    if (pointerFrameRef.current !== null) {
      cancelAnimationFrame(pointerFrameRef.current);
      pointerFrameRef.current = null;
    }
    pointerPointRef.current = null;
    const el = cardRef.current;
    if (el) {
      el.style.removeProperty("--spot-x");
      el.style.removeProperty("--spot-y");
    }
    if (tiltRef.current) tiltRef.current.style.transform = "";
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ animationDelay: `${delay}s` }}
      className={cn(
        "home-enter group relative rounded-2xl border transition-[box-shadow,border-color] duration-500 overflow-hidden",
        "border-white/50 bg-white/75 shadow-[0_8px_40px_rgba(0,48,135,0.08)]",
        "dark:border-white/[0.08] dark:bg-[#050d24]/80 dark:shadow-[0_12px_50px_rgba(0,0,0,0.5)]",
        "hover:shadow-[0_20px_60px_rgba(0,48,135,0.18)] dark:hover:shadow-[0_20px_60px_rgba(59,130,246,0.2)]",
        className
      )}
    >
      <div
        className="pointer-events-none absolute -inset-px rounded-2xl opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{
          background: "radial-gradient(500px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(0, 48, 135, 0.12), rgba(176, 8, 40, 0.06) 40%, transparent 75%)",
        }}
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent dark:via-blue-300/25" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-slate-400/15 to-transparent dark:via-blue-400/10" aria-hidden="true" />
      <div ref={tiltRef} className="home-spot-tilt relative z-10 h-full">
        <div className="h-full" style={{ transform: "translateZ(20px)" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** ═══════════════════ COMPONENTE PRINCIPAL ═══════════════════ */
export function HomeHeroSection({ onSelectForm }) {
  const { t, language } = useLanguage();
  const isEs = language !== "en";
  const [hudTab, setHudTab] = useState("pulse");
  const heroRef = useRef(null);
  const spotRef = useRef(null);
  const pointerFrameRef = useRef(null);
  const pointerPointRef = useRef(null);
  const [heroIdle, setHeroIdle] = useState(true);
  const { data: insights, loading: insightsLoading } = usePublicInsights();

  // Con el hero fuera de pantalla se marca `home-hero--idle` (el CSS pausa
  // los bucles decorativos) y el canvas deja de dibujar por su observer.
  useEffect(() => {
    const section = heroRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHeroIdle(!entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // Spotlight del puntero con rAF: un movimiento por frame como máximo y
  // variables CSS directas (sin repintar un degradado en cada `pointermove`).
  function handleHeroMouseMove(e) {
    pointerPointRef.current = { x: e.clientX, y: e.clientY };
    if (pointerFrameRef.current !== null) return;
    pointerFrameRef.current = requestAnimationFrame(() => {
      pointerFrameRef.current = null;
      const spot = spotRef.current;
      const point = pointerPointRef.current;
      if (!spot || !point || !heroRef.current) return;
      const rect = heroRef.current.getBoundingClientRect();
      spot.style.setProperty("--home-sx", `${point.x - rect.left}px`);
      spot.style.setProperty("--home-sy", `${point.y - rect.top}px`);
    });
  }

  const analytics = useMemo(() => {
    if (!insights || insightsLoading) {
      return {
        responsesCount: 0, formsCount: 0, entitiesCount: 0, avgResponses: 0,
        topForms: [], maxTopCount: 1, tickerItems: [],
        chartSeries: [18, 25, 22, 34, 31, 48, 44, 62, 59, 78, 85, 96],
        totalViews: 0, conversion: 0,
      };
    }
    const stats = insights.stats || {};
    const topForms = insights.topForms || [];
    const formattedTopForms = topForms
      .map((f, idx) => ({
        id: f.id,
        title: f.title || (isEs ? `Formulario #${idx + 1}` : `Form #${idx + 1}`),
        category: f.theme || f.entity || "General",
        count: f.responses || 0,
        raw: f,
      }))
      .sort((a, b) => b.count - a.count);
    const maxTopCount = formattedTopForms[0]?.count || 1;
    const chartSeries = (insights.timeline || []).map((tItem) => tItem.count || 0);
    return {
      responsesCount: stats.totalResponses || 0,
      formsCount: stats.published || stats.totalForms || 0,
      entitiesCount: 0,
      avgResponses: stats.totalForms > 0 ? (stats.totalResponses || 0) / stats.totalForms : 0,
      topForms: formattedTopForms.slice(0, 3),
      maxTopCount,
      tickerItems: formattedTopForms.slice(0, 8),
      chartSeries: chartSeries.length >= 2 ? chartSeries : [18, 25, 22, 34, 31, 48, 44, 62, 59, 78, 85, 96],
      totalViews: stats.totalViews || 0,
      conversion: stats.conversion || 0,
    };
  }, [insights, insightsLoading, isEs]);

  const copy = {
    badge: t("heroBadge") !== "heroBadge" ? t("heroBadge") : isEs ? "ECOSISTEMA DE INTELIGENCIA Y PARTICIPACIÓN" : "INTELLIGENCE & PARTICIPATION ECOSYSTEM",
    title1: t("heroTitleLine1") !== "heroTitleLine1" ? t("heroTitleLine1") : isEs ? "La nueva era de los" : "The next era of",
    title2: t("heroTitleLine2") !== "heroTitleLine2" ? t("heroTitleLine2") : isEs ? "formularios inteligentes" : "intelligent forms",
    subtitle: t("heroSubtitle") !== "heroSubtitle" ? t("heroSubtitle") : isEs ? "Crea encuestas impulsadas por IA, recopila participación en tiempo real y visualiza el pulso estadístico de cada iniciativa desde un solo lugar." : "Build AI-assisted surveys, capture real-time participation, and visualize statistical telemetry for every initiative in one place.",
    ctaPrimary: t("heroCtaPrimary") !== "heroCtaPrimary" ? t("heroCtaPrimary") : isEs ? "Explorar formularios" : "Explore forms",
    ctaSecondary: t("heroCtaSecondary") !== "heroCtaSecondary" ? t("heroCtaSecondary") : isEs ? "Analítica global" : "Global analytics",
    catalogBadge: isEs ? "PARTICIPACIÓN CIUDADANA E INSTITUCIONAL" : "PUBLIC & INSTITUTIONAL PARTICIPATION",
    catalogTitle: t("heroDividerLabel") !== "heroDividerLabel" ? t("heroDividerLabel") : isEs ? "Consultas y Formularios Públicos Disponibles" : "Available Public Surveys & Forms",
    catalogDescription: isEs ? "Selecciona cualquiera de las iniciativas abiertas a continuación para aportar tu opinión, completar trámites digitales o participar en estudios estadísticos activos. Tus respuestas alimentan directamente los indicadores en tiempo real." : "Select any of the open initiatives below to share your feedback, complete digital procedures, or participate in active statistical studies. Your responses directly power real-time insights.",
  };

  return (
    <section
      ref={heroRef}
      onMouseMove={handleHeroMouseMove}
      className={cn(
        "relative overflow-hidden rounded-[2.5rem] border border-white/60 dark:border-white/[0.08] bg-gradient-to-br from-slate-50 via-white to-blue-50/50 dark:from-[#020617] dark:via-[#050d24] dark:to-[#0a0520] mb-10 shadow-[0_30px_90px_-20px_rgba(0,48,135,0.2)] dark:shadow-[0_30px_100px_-20px_rgba(59,130,246,0.15)]",
        heroIdle && "home-hero--idle",
      )}
      aria-labelledby="hero-title"
    >
      {/* CAPA 1: Grid cibernético 3D + partículas (optimizado) */}
      <div className="absolute inset-0 opacity-80 dark:opacity-60">
        <CyberGridCanvas />
      </div>

      {/* CAPA 2: Aurora de fondo (degradado radial + transform, sin blur gigante) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="home-aurora--blue absolute -top-40 -left-20 h-[500px] w-[500px] rounded-full" />
        <div className="home-aurora--red absolute -bottom-32 -right-20 h-[480px] w-[480px] rounded-full" />
        <div className="home-aurora--cyan home-aurora--center absolute top-1/3 h-[400px] w-[400px] rounded-full" />
      </div>

      {/* CAPA 3: Spotlight interactivo del cursor (sigue al puntero por rAF) */}
      <div
        ref={spotRef}
        className="pointer-events-none absolute inset-0 opacity-80 dark:opacity-100"
        style={{
          background: "radial-gradient(700px circle at var(--home-sx, 500px) var(--home-sy, 200px), rgba(59, 130, 246, 0.12), rgba(176, 8, 40, 0.05) 40%, transparent 75%)",
        }}
        aria-hidden="true"
      />

      {/* CAPA 4: Scan lines holográficas sutiles */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.03] dark:opacity-[0.05]"
        style={{
          backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.5) 2px, rgba(255,255,255,0.5) 3px)",
        }}
        aria-hidden="true"
      />

      {/* ═══════════ CONTENIDO PRINCIPAL ═══════════ */}
      <div className="relative z-10 px-6 pt-12 pb-10 sm:px-10 sm:pt-16 lg:px-16 lg:pt-20">
        {/* NIVEL 1: HERO */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center mb-16">
          {/* Columna Izquierda */}
          <div className="lg:col-span-7 text-left">
            {/* Badge */}
            <div className="home-enter inline-flex items-center gap-3 px-5 py-2 rounded-full border border-[#003087]/20 dark:border-blue-400/25 bg-white/85 dark:bg-blue-950/70 shadow-lg shadow-blue-500/5 mb-8">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#B00828] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-gradient-to-br from-[#B00828] to-[#ff4d6d]" />
              </span>
              <span className="text-[11px] sm:text-xs font-bold tracking-[0.14em] text-[#003087] dark:text-blue-200 uppercase">
                {copy.badge}
              </span>
              <div className="h-4 w-px bg-slate-300 dark:bg-white/20" />
              <Sparkles className="h-3.5 w-3.5 text-[#B00828] dark:text-[#ff4d6d]" />
            </div>

            {/* Título */}
            <h1
              id="hero-title"
              style={{ animationDelay: "0.1s" }}
              className="home-enter text-4xl sm:text-6xl lg:text-[4.5rem] font-black tracking-tight text-slate-900 dark:text-white leading-[1.05]"
            >
              {copy.title1}{" "}
              <span className="relative block mt-2">
                <span className="bg-gradient-to-r from-[#003087] via-[#1e5fd9] via-50% to-[#B00828] dark:from-blue-300 dark:via-indigo-200 dark:to-[#ff4d6d] bg-clip-text text-transparent">
                  {copy.title2}
                </span>
                <span className="home-underline absolute -bottom-3 left-0 right-0 h-1 rounded-full bg-gradient-to-r from-[#003087] via-[#3b82f6] to-[#B00828] opacity-60" />
              </span>
            </h1>

            {/* Subtítulo */}
            <p
              style={{ animationDelay: "0.2s" }}
              className="home-enter mt-8 max-w-2xl text-base sm:text-lg text-slate-600 dark:text-slate-300/90 leading-relaxed"
            >
              {copy.subtitle}
            </p>

            {/* CTAs */}
            <div
              style={{ animationDelay: "0.3s" }}
              className="home-enter mt-10 flex flex-wrap items-center gap-4"
            >
              <a
                href="#formularios"
                className="group relative inline-flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#003087] via-[#003ea8] to-[#B00828] px-8 py-4 text-sm sm:text-base font-bold text-white shadow-[0_12px_40px_-8px_rgba(0,48,135,0.5)] hover:shadow-[0_16px_50px_-6px_rgba(176,8,40,0.5)] transition-all duration-500 overflow-hidden"
              >
                <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
                <BarChart3 className="relative h-4 w-4 text-amber-200 transition-transform duration-500 group-hover:rotate-12 group-hover:scale-110" />
                <span className="relative">{copy.ctaSecondary}</span>
                <ArrowUpRight className="relative h-4 w-4 transition-transform duration-500 group-hover:translate-x-1 group-hover:-translate-y-1" />
              </a>

              <a
                href="#centro-analitico"
                className="group inline-flex items-center justify-center gap-2.5 rounded-2xl border border-slate-300/60 dark:border-white/15 bg-white/80 dark:bg-white/10 px-7 py-4 text-sm sm:text-base font-bold text-slate-700 dark:text-slate-200 hover:border-[#003087]/40 dark:hover:border-blue-400/40 hover:bg-white/90 dark:hover:bg-white/15 transition-all duration-500"
              >
                <TrendingUp className="h-4 w-4 text-[#003087] dark:text-blue-300 transition-transform duration-500 group-hover:scale-110" />
                <span>{isEs ? "Ver telemetría" : "View telemetry"}</span>
                <ChevronRight className="h-4 w-4 transition-transform duration-500 group-hover:translate-x-1" />
              </a>
            </div>

            {/* Mini stats */}
            <div
              style={{ animationDelay: "0.5s" }}
              className="home-enter mt-10 flex flex-wrap items-center gap-6 text-xs"
            >
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    <CountUp end={analytics.responsesCount} />
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">{isEs ? "respuestas verificadas" : "verified responses"}</p>
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-white/10" />
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#003087]/10 dark:bg-blue-500/20 text-[#003087] dark:text-blue-300">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    <CountUp end={analytics.formsCount} />
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">{isEs ? "formularios activos" : "active forms"}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Columna Derecha: CONSOLA HOLOGRÁFICA */}
          <div
            style={{ animationDelay: "0.2s" }}
            className="home-enter home-enter--pop lg:col-span-5"
          >
            <div className="relative">
              <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-[#003087]/15 via-transparent to-[#B00828]/15 dark:from-blue-500/15 dark:to-[#ff4d6d]/10 blur-2xl" aria-hidden="true" />

              <div className="relative rounded-3xl border border-white/70 dark:border-white/[0.1] bg-white/90 dark:bg-[#050d24]/85 p-6 sm:p-7 shadow-[0_30px_80px_-20px_rgba(0,48,135,0.25)] dark:shadow-[0_30px_90px_-15px_rgba(59,130,246,0.15)]">
                {/* Header de la consola */}
                <div className="flex items-center justify-between gap-2 pb-5 mb-5 border-b border-slate-200/60 dark:border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="absolute inset-0 rounded-full bg-[#B00828] blur-md opacity-50 animate-pulse" />
                      <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#B00828] to-[#80041b] text-white shadow-lg">
                        <Radar className="h-4 w-4" />
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                        {isEs ? "Centro de Comando" : "Command Center"}
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {isEs ? "Telemetría en Vivo" : "Live Telemetry"}
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex rounded-xl bg-slate-100/90 dark:bg-white/10 p-1 border border-slate-200/60 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setHudTab("pulse")}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-300",
                        hudTab === "pulse"
                          ? "bg-gradient-to-r from-[#003087] to-[#1e5fd9] text-white shadow-md"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      )}
                    >
                      {isEs ? "Pulso" : "Pulse"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHudTab("ranking")}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-300",
                        hudTab === "ranking"
                          ? "bg-gradient-to-r from-[#B00828] to-[#ff4d6d] text-white shadow-md"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      )}
                    >
                      {isEs ? "Top" : "Top"}
                    </button>
                  </div>
                </div>

                {hudTab === "pulse" ? (
                  <div key="pulse-view" className="home-enter space-y-5">
                      <div className="relative rounded-2xl bg-gradient-to-br from-[#003087]/8 via-white to-[#B00828]/8 dark:from-[#003087]/25 dark:via-transparent dark:to-[#B00828]/15 p-5 border border-[#003087]/15 dark:border-white/10 overflow-hidden">
                        <div className="absolute top-0 right-0 h-24 w-24 rounded-full bg-[#3b82f6]/20 blur-2xl" />
                        <div className="relative flex items-center justify-between gap-4">
                          <div className="flex-1">
                            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 mb-2">
                              {isEs ? "Participación acumulada" : "Total participation"}
                            </p>
                            <div className="flex items-baseline gap-2">
                              <CountUp
                                end={analytics.responsesCount}
                                className="text-4xl sm:text-5xl font-black bg-gradient-to-br from-slate-900 to-slate-600 dark:from-white dark:to-slate-300 bg-clip-text text-transparent"
                              />
                              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                <TrendingUp className="h-3 w-3" />
                                {isEs ? "respuestas" : "responses"}
                              </span>
                            </div>
                          </div>
                          <div className="shrink-0">
                            <AccumulatedParticipationEmblem size={90} />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200/60 dark:border-white/10 bg-gradient-to-br from-slate-50/80 to-white/40 dark:from-white/[0.03] dark:to-transparent p-4">
                        <div className="flex items-center justify-between text-xs mb-3">
                          <span className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                            <Waves className="h-3.5 w-3.5 text-[#003087] dark:text-blue-300" />
                            {isEs ? "Curva de actividad" : "Activity curve"}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#B00828] dark:text-[#ff4d6d]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#B00828] animate-pulse" />
                            {isEs ? "Tiempo real" : "Real-time"}
                          </span>
                        </div>
                        <div className="h-24 w-full text-slate-400">
                          <HolographicWaveChart data={analytics.chartSeries} id="hud-holo" />
                        </div>
                      </div>
                  </div>
                ) : (
                  <div key="ranking-view" className="home-enter space-y-3">
                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Flame className="h-3.5 w-3.5 text-[#B00828]" />
                        {isEs ? "Formularios con mayor volumen:" : "Highest volume forms:"}
                      </p>

                      {analytics.topForms.length > 0 ? (
                        analytics.topForms.map((item, idx) => {
                          const pct = Math.max(12, Math.round((item.count / analytics.maxTopCount) * 100));
                          return (
                            <div
                              key={item.id}
                              style={{ animationDelay: `${idx * 0.1}s` }}
                              onClick={() => onSelectForm && onSelectForm(item.raw)}
                              className={cn(
                                "home-enter group rounded-xl border border-slate-200/70 dark:border-white/10 bg-gradient-to-r from-white/80 to-slate-50/60 dark:from-white/[0.04] dark:to-transparent p-4 transition-all duration-300",
                                onSelectForm && "cursor-pointer hover:border-[#003087]/40 dark:hover:border-blue-400/40 hover:shadow-md"
                              )}
                            >
                              <div className="flex items-center justify-between gap-3 mb-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#B00828] to-[#80041b] text-white text-xs font-black shadow-md">
                                    #{idx + 1}
                                  </span>
                                  <span className="font-bold text-slate-800 dark:text-slate-100 truncate text-sm">
                                    {item.title}
                                  </span>
                                </div>
                                <span className="shrink-0 font-black text-[#003087] dark:text-blue-300 text-sm">
                                  {item.count}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                                <div
                                  style={{ "--bar-scale": pct / 100, animationDelay: `${idx * 0.1 + 0.2}s` }}
                                  className="home-bar-fill h-full w-full rounded-full bg-gradient-to-r from-[#003087] via-[#3b82f6] to-[#B00828] shadow-[0_0_12px_rgba(59,130,246,0.5)]"
                                />
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                          {isEs ? "Los formularios más activos aparecerán aquí automáticamente." : "Most active forms will automatically appear here."}
                        </div>
                      )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* NIVEL 2: BENTO GRID HOLOGRÁFICO */}
        <div id="centro-analitico" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5">
          <SpotlightCard delay={0.3} className="sm:col-span-2 lg:col-span-5 p-7">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3.5">
                <div className="relative">
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#B00828] to-[#80041b] blur-lg opacity-40" />
                  <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#B00828] to-[#80041b] text-white shadow-lg">
                    <ClipboardCheck className="h-6 w-6" />
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    {isEs ? "Impacto Total" : "Total Impact"}
                  </p>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {isEs ? "Respuestas procesadas" : "Processed responses"}
                  </h3>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <Activity className="h-3 w-3" />
                {isEs ? "Verificado" : "Verified"}
              </span>
            </div>

            <div className="mt-6 flex items-baseline justify-between">
              <CountUp
                end={analytics.responsesCount}
                className="text-5xl sm:text-6xl font-black tracking-tight bg-gradient-to-br from-slate-900 via-slate-700 to-slate-900 dark:from-white dark:via-slate-200 dark:to-white bg-clip-text text-transparent"
              />
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-[100px] text-right">
                {isEs ? "en toda la plataforma" : "platform-wide"}
              </span>
            </div>
          </SpotlightCard>

          <SpotlightCard delay={0.4} className="lg:col-span-3 p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-[#003087]/10 dark:bg-blue-500/20 text-[#003087] dark:text-blue-300">
                <Layers className="h-5 w-5" />
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#003087] dark:text-blue-300 bg-[#003087]/10 dark:bg-blue-500/15 px-3 py-1 rounded-full border border-[#003087]/20 dark:border-blue-400/20">
                {isEs ? "Activos" : "Live"}
              </span>
            </div>
            <div className="mt-5">
              <CountUp end={analytics.formsCount} className="text-4xl sm:text-5xl font-black text-slate-900 dark:text-white" />
              <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400">
                {isEs ? "Formularios publicados" : "Published forms"}
              </p>
            </div>
          </SpotlightCard>

          <SpotlightCard delay={0.5} className="lg:col-span-2 p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Award className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-5">
              <CountUp end={analytics.avgResponses} decimals={1} className="text-4xl font-black text-slate-900 dark:text-white" />
              <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                {isEs ? "Media / formulario" : "Avg / form"}
              </p>
            </div>
          </SpotlightCard>

          <SpotlightCard delay={0.6} className="lg:col-span-2 p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                <Building2 className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-5">
              {analytics.entitiesCount > 0 ? (
                <CountUp end={analytics.entitiesCount} className="text-4xl font-black text-slate-900 dark:text-white" />
              ) : (
                <span className="text-4xl font-black bg-gradient-to-r from-[#003087] to-[#B00828] dark:from-blue-300 dark:to-[#ff4d6d] bg-clip-text text-transparent">
                  100%
                </span>
              )}
              <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                {analytics.entitiesCount > 0
                  ? isEs ? "Entidades" : "Entities"
                  : isEs ? "Multiplataforma" : "Cross-platform"}
              </p>
            </div>
          </SpotlightCard>
        </div>
      </div>

      {/* NIVEL 3: CINTA DE TELEMETRÍA */}
      {analytics.tickerItems.length > 0 && (
        <div className="relative border-y border-slate-200/60 dark:border-white/10 bg-gradient-to-r from-[#003087]/[0.03] via-white/50 to-[#B00828]/[0.03] dark:from-[#003087]/20 dark:via-transparent dark:to-[#B00828]/15 py-4 overflow-hidden">
          <div className="flex items-center gap-6 overflow-x-auto no-scrollbar px-6 sm:px-10">
            <span className="shrink-0 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-[#B00828] dark:text-[#ff4d6d]">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#B00828] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#B00828]" />
              </span>
              {isEs ? "En curso:" : "Active now:"}
            </span>
            <div className="flex items-center gap-3">
              {analytics.tickerItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectForm && onSelectForm(item.raw)}
                  className="shrink-0 inline-flex items-center gap-2.5 rounded-full border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-slate-900/90 px-4 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#003087]/40 dark:hover:border-blue-400/40 hover:bg-white dark:hover:bg-slate-900 transition-all duration-300"
                >
                  <span className="truncate max-w-[180px] font-semibold">{item.title}</span>
                  <span className="rounded-full bg-gradient-to-r from-[#003087] to-[#1e5fd9] dark:from-blue-500 dark:to-blue-400 px-2.5 py-0.5 text-[10px] font-black text-white shadow-sm">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* NIVEL 4: PORTAL AL CATÁLOGO */}
      <div
        id="formularios"
        className="relative z-10 px-6 py-8 sm:px-10 sm:py-10 lg:px-16 bg-gradient-to-r from-[#003087]/[0.04] via-white/60 to-[#B00828]/[0.04] dark:from-[#003087]/25 dark:via-[#050d24]/80 dark:to-[#B00828]/15 border-t border-slate-200/60 dark:border-white/10"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-3xl text-left">
            <div className="inline-flex items-center gap-2.5 text-[10px] font-black uppercase tracking-[0.18em] text-[#003087] dark:text-blue-300 mb-3">
              <Hexagon className="h-3.5 w-3.5" />
              <span>{copy.catalogBadge}</span>
            </div>

            <h2 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              {copy.catalogTitle}
            </h2>

            <p className="mt-3 text-sm sm:text-[15px] text-slate-600 dark:text-slate-300/90 leading-relaxed">
              {copy.catalogDescription}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-white/[0.08] px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                {isEs ? "Acceso directo sin fricción" : "Direct frictionless access"}
              </span>
              <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-white/[0.08] px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <ShieldCheck className="h-3.5 w-3.5 text-[#003087] dark:text-blue-400" />
                {isEs ? "Datos protegidos y verificados" : "Protected & verified data"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 self-start lg:self-center shrink-0">
            <div className="relative">
              <div className="absolute -inset-2 rounded-3xl bg-gradient-to-br from-[#003087]/20 to-[#B00828]/20 blur-xl" />
              <div className="relative flex items-center gap-4 rounded-2xl border border-[#003087]/20 dark:border-blue-400/20 bg-white/95 dark:bg-slate-900/85 px-5 py-4 shadow-lg">
                <div className="relative">
                  <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-[#003087] to-[#B00828] blur-md opacity-50" />
                  <div className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#003087] to-[#B00828] text-white shadow-md">
                    <Layers className="h-6 w-6" />
                  </div>
                </div>
                <div className="text-left">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    {isEs ? "Disponibles ahora" : "Available now"}
                  </p>
                  <p className="text-2xl font-black text-slate-900 dark:text-white leading-tight">
                    {analytics.formsCount}{" "}
                    <span className="text-xs font-bold text-[#003087] dark:text-blue-300">
                      {isEs ? "formularios" : "forms"}
                    </span>
                  </p>
                </div>
                <div
                  className="home-bob ml-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#003087]/10 dark:bg-blue-500/20 text-[#003087] dark:text-blue-300"
                  aria-hidden="true"
                >
                  <ArrowDown className="h-4 w-4" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
