/**
 * Charts de los documentos exportados (Excel, Word y PDF), dibujados una sola
 * vez en un canvas del navegador y convertidos a PNG.
 *
 * Es la misma tecnica que usa `exportService.js` para el logo
 * (`loadLogoPng`): un PNG es el unico formato de imagen que aceptan a la vez
 * ExcelJS, `docx` y jsPDF, asi que el mismo dibujo se incrusta en los tres
 * documentos y no pueden divergir entre si. Un chart por formato (primitivas
 * en jsPDF, tablas sombreadas en Word, data-bars de Excel) daria tres
 * documentos distintos y multiplicaria el mantenimiento.
 *
 * Sin canvas (la sonda de Node, un navegador sin `toDataURL`) devuelve
 * `null` y cada generador omite la seccion de chart: su tabla de datos
 * gemela sigue en el documento, asi que la informacion no se pierde. El
 * dibujo en si solo puede probarlo el navegador, igual que la obtencion del
 * PNG del logo.
 *
 * Los colores no se deciden aqui: vienen de la paleta de
 * `lib/exportTheme.js` (`seriesColors`, `track`, `neutral`), de modo que los
 * charts salen siempre del acento de la cuenta.
 */

import { hexToRgb, seriesColors } from "./exportTheme.js";

/* Sin supersampling: se dibuja al tamaño al que se incrusta (los documentos
 * muestran los charts a 640-780 px de ancho). Dibujar al doble cuadruplicaba
 * los píxeles —y con ellos el tiempo de codificar cada PNG y el tamaño de los
 * tres documentos— sin que en pantalla se notase: medido con un formulario de
 * 30 preguntas, 32 charts a 1920 px eran 7,1 MB de PNG y el PDF tardaba
 * 6,4 s en re-codificarlos; a 960 px el PDF baja a ~1/4 de eso. */
const SS = 1;
const W = 960;
const FONT = 'Manrope, "Segoe UI", Arial, sans-serif';
const numFmt = new Intl.NumberFormat();

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? numFmt.format(n) : "0";
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Aclara hacia el blanco; el extremo claro del degradado de una barra. */
function lighten(hex, weight) {
  const { r, g, b } = hexToRgb(hex);
  const lift = (c) => Math.round(c + (255 - c) * weight);
  return `rgb(${lift(r)}, ${lift(g)}, ${lift(b)})`;
}

function isOther(label) {
  return /^\s*(otros|otro|other|others)\b/i.test(String(label || ""));
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * SS);
  canvas.height = Math.round(height * SS);
  const ctx = canvas.getContext("2d");
  ctx.scale(SS, SS);
  ctx.textBaseline = "middle";
  return { canvas, ctx };
}

/* `roundRect` de Canvas2D es reciente en algunos motores; el path manual
 * cuesta cuatro lineas y vale en todos. */
function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function truncate(ctx, text, maxW) {
  let s = String(text ?? "—");
  if (ctx.measureText(s).width <= maxW) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

/** Techo "bonito" del eje Y para que las rejillas lean bien sin desperdiciar
 * media altura del grafico (un pico de 57 pide 75, no 100). */
function niceMax(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  return steps.find((s) => n <= s) * pow;
}

/* ─── Area: evolucion diaria ───────────────────────────────────────────────── */

const AREA_H = 340;

function curvePath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    ctx.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y
    );
  }
}

function drawArea(ctx, data, palette) {
  const values = (data.values || []).map((v) => Number(v) || 0);
  const categories = data.categories || [];
  if (!values.length) return;

  const padL = 66;
  const padR = 30;
  const padT = 48;
  const padB = 44;
  const plotW = W - padL - padR;
  const plotH = AREA_H - padT - padB;
  const baseY = padT + plotH;
  const maxV = niceMax(Math.max(0, ...values));

  /* Rejilla horizontal punteada + cifras del eje Y. */
  ctx.lineWidth = 1.5;
  ctx.font = `600 20px ${FONT}`;
  for (let i = 0; i <= 4; i += 1) {
    const f = i / 4;
    const y = baseY - plotH * f;
    ctx.strokeStyle = palette.rule;
    ctx.setLineDash(i === 0 ? [] : [7, 9]);
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.fillText(num(Math.round(maxV * f)), padL - 12, y);
  }

  const points = values.map((v, i) => ({
    x: padL + (values.length === 1 ? plotW / 2 : (i / (values.length - 1)) * plotW),
    y: baseY - (v / maxV) * plotH,
    v,
  }));

  if (points.length > 1) {
    /* Relleno bajo la curva: degradado del tono de marca a casi nada. */
    const grad = ctx.createLinearGradient(0, padT, 0, baseY);
    grad.addColorStop(0, rgba(palette.strong, 0.32));
    grad.addColorStop(1, rgba(palette.strong, 0.03));
    const first = points[0];
    const last = points[points.length - 1];
    curvePath(ctx, points);
    ctx.lineTo(last.x, baseY);
    ctx.lineTo(first.x, baseY);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    curvePath(ctx, points);
    ctx.strokeStyle = palette.strong;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  }

  /* Pico: halo, punto con anillo y la cifra encima. Es el dato que se lee
   * antes de mirar el eje. */
  let peak = points[0];
  for (const p of points) if (p.v > peak.v) peak = p;
  ctx.beginPath();
  ctx.arc(peak.x, peak.y, 16, 0, Math.PI * 2);
  ctx.fillStyle = rgba(palette.strong, 0.18);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(peak.x, peak.y, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = palette.paper;
  ctx.fill();
  ctx.strokeStyle = palette.strong;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = palette.ink;
  ctx.font = `800 27px ${FONT}`;
  ctx.textAlign = "center";
  const labelX = Math.min(Math.max(peak.x, padL + 44), padL + plotW - 44);
  ctx.fillText(num(peak.v), labelX, Math.max(24, peak.y - 30));

  /* Punto final, si no es el pico. */
  const last = points[points.length - 1];
  if (points.length > 1 && last !== peak) {
    ctx.beginPath();
    ctx.arc(last.x, last.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = palette.strong;
    ctx.fill();
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  /* Eje X: como mucho seis rotulos, siempre el primero y el ultimo. */
  ctx.fillStyle = palette.muted;
  ctx.font = `500 20px ${FONT}`;
  ctx.textAlign = "center";
  const step = Math.max(1, Math.ceil(points.length / 6));
  points.forEach((p, i) => {
    if (i % step !== 0 && i !== points.length - 1) return;
    ctx.fillText(truncate(ctx, categories[i] ?? "", 112), p.x, baseY + 28);
  });
}

/* ─── Barras horizontales: desglose por pregunta y formularios destacados ──── */

const HBAR = { barH: 30, gap: 18, padT: 20, padB: 20, labelW: 292, valueW: 176, maxItems: 10 };

/* «Formularios destacados» (`wrapLabels: true` en el modelo): el nombre del
 * formulario es dato de la persona y llega largo; cortarlo con «…» lo dejaba
 * ilegible (no se sabía qué formulario era). Ahí el rótulo se parte por
 * palabras en DOS líneas como máximo —es el tamaño de letra el que cede, no
 * el texto: se baja hasta que el nombre más largo quepa en dos líneas, con
 * UN solo tamaño para todo el chart— y se centra horizontalmente en su
 * columna (sobre el centro de la columna de rótulos) y verticalmente sobre
 * su barra: si el nombre ocupa dos líneas, la fila crece y la barra se
 * centra en ella. Sin la marca, el desglose por pregunta conserva su
 * comportamiento de siempre: una línea a la izquierda con recorte «…». */
const HBAR_LABEL_FONT = 23;
const HBAR_WRAP_FONT_SIZES = [23, 22, 21, 20, 19, 18, 17];
const HBAR_WRAP_MAX_LINES = 2;
const HBAR_LABEL_MAX_W = HBAR.labelW - 14;

function hbarItems(data) {
  return [...(data.items || [])]
    .sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))
    .slice(0, HBAR.maxItems);
}

/** Parte `text` por palabras en líneas que caben en `maxW` según `measure`.
 * Una palabra más ancha que la columna se parte por caracteres: el texto
 * completo siempre aparece, nunca se recorta con «…». */
export function wrapTextToLines(text, maxW, measure) {
  const words = String(text ?? "—").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [String(text ?? "—")];
  const lines = [];
  let current = "";
  const flush = () => {
    if (current) {
      lines.push(current);
      current = "";
    }
  };
  const breakWord = (word) => {
    let chunk = "";
    for (const ch of word) {
      const candidate = chunk + ch;
      if (chunk && measure(candidate) > maxW) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = candidate;
      }
    }
    return chunk;
  };
  for (const word of words) {
    if (measure(word) > maxW) {
      flush();
      current = breakWord(word);
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (measure(candidate) <= maxW) {
      current = candidate;
    } else {
      flush();
      current = word;
    }
  }
  flush();
  return lines.length ? lines : [String(text ?? "—")];
}

/**
 * Disposición de las barras horizontales: rótulos ya partidos en líneas,
 * alto de cada fila y alto total del PNG. `measure(text, fontSize)` mide en
 * píxeles del canvas; así la sonda puede comprobar el reparto sin canvas y
 * el dibujo y el alto salen del mismo cálculo (si difirieran, el PNG nacería
 * con una altura que no es la que pinta).
 */
export function hbarLayout(data, measure) {
  const items = hbarItems(data);
  const wrap = Boolean(data?.wrapLabels);
  if (!wrap) {
    return {
      items,
      wrap: false,
      fontSize: HBAR_LABEL_FONT,
      lineHeight: Math.ceil(HBAR_LABEL_FONT * 1.22),
      rows: items.map((it) => [String(it.label ?? "—")]),
      rowHeights: items.map(() => HBAR.barH),
      height: Math.max(
        150,
        HBAR.padT + HBAR.padB + items.length * (HBAR.barH + HBAR.gap) - (items.length ? HBAR.gap : 0),
      ),
    };
  }

  let chosen = null;
  for (const fontSize of HBAR_WRAP_FONT_SIZES) {
    const rows = items.map((it) => wrapTextToLines(it.label, HBAR_LABEL_MAX_W, (t) => measure(t, fontSize)));
    if (rows.every((lines) => lines.length <= HBAR_WRAP_MAX_LINES)) {
      chosen = { fontSize, rows };
      break;
    }
  }
  if (!chosen) {
    /* Ni al menor tamaño cabe en dos líneas (nombre excepcionalmente
     * largo): manda que se lea entero, así que se parte en las líneas que
     * necesite en vez de recortarlo. */
    const fontSize = HBAR_WRAP_FONT_SIZES[HBAR_WRAP_FONT_SIZES.length - 1];
    chosen = {
      fontSize,
      rows: items.map((it) => wrapTextToLines(it.label, HBAR_LABEL_MAX_W, (t) => measure(t, fontSize))),
    };
  }
  const lineHeight = Math.ceil(chosen.fontSize * 1.22);
  const rowHeights = chosen.rows.map((lines) => Math.max(HBAR.barH, lines.length * lineHeight));
  const rowsTotal = rowHeights.reduce((sum, h) => sum + h, 0);
  return {
    items,
    wrap: true,
    fontSize: chosen.fontSize,
    lineHeight,
    rows: chosen.rows,
    rowHeights,
    height: Math.max(
      150,
      HBAR.padT + HBAR.padB + rowsTotal + Math.max(0, items.length - 1) * HBAR.gap,
    ),
  };
}

let measureCtx = null;
function measureWithCanvas(text, fontSize) {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  measureCtx.font = `600 ${fontSize}px ${FONT}`;
  return measureCtx.measureText(text).width;
}

function hbarHeight(data) {
  if (!data?.wrapLabels || typeof document === "undefined") {
    const n = hbarItems(data).length;
    return Math.max(150, HBAR.padT + HBAR.padB + n * (HBAR.barH + HBAR.gap) - HBAR.gap);
  }
  return hbarLayout(data, measureWithCanvas).height;
}

function drawHbar(ctx, data, palette) {
  const layout = hbarLayout(data, (text, fontSize) => {
    ctx.font = `600 ${fontSize}px ${FONT}`;
    return ctx.measureText(text).width;
  });
  const items = layout.items;
  if (!items.length) return;
  const { barH, gap, padT, labelW, valueW } = HBAR;
  const x0 = labelW + 18;
  const barW = W - x0 - valueW - 16;
  const maxV = Math.max(1, ...items.map((it) => Number(it.value) || 0));
  const colors = seriesColors(palette, items.length);

  let rowY = padT;
  items.forEach((it, i) => {
    const rowH = layout.rowHeights[i];
    /* La barra va centrada en su fila: con rótulo a dos líneas la fila es
     * más alta que la barra, y centrarla es lo que mantiene la fila --nombre,
     * barra y valor-- alineada como un solo renglón. */
    const y = rowY + (rowH - barH) / 2;
    const value = Number(it.value) || 0;
    const color = isOther(it.label) ? palette.neutral : colors[i];

    ctx.fillStyle = palette.ink;
    if (layout.wrap) {
      /* Nombre completo en su columna, centrado horizontalmente sobre el
       * centro de la columna de rótulos y verticalmente sobre la fila. */
      const lines = layout.rows[i];
      const centerY = rowY + rowH / 2;
      ctx.font = `600 ${layout.fontSize}px ${FONT}`;
      ctx.textAlign = "center";
      lines.forEach((line, li) => {
        ctx.fillText(line, labelW / 2, centerY + (li - (lines.length - 1) / 2) * layout.lineHeight);
      });
    } else {
      ctx.font = `600 ${HBAR_LABEL_FONT}px ${FONT}`;
      ctx.textAlign = "left";
      ctx.fillText(truncate(ctx, it.label, labelW - 14), 4, y + barH / 2 + 1);
    }

    /* Pista completa en gris casi imperceptible: la barra parcial se lee
     * contra ella sin necesitar el eje numerico. */
    roundedRect(ctx, x0, y, barW, barH, barH / 2);
    ctx.fillStyle = palette.track;
    ctx.fill();

    if (value > 0) {
      const fw = Math.max(barH, (value / maxV) * barW);
      const grad = ctx.createLinearGradient(x0, 0, x0 + barW, 0);
      grad.addColorStop(0, color);
      grad.addColorStop(1, lighten(color, 0.22));
      roundedRect(ctx, x0, y, fw, barH, barH / 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    ctx.font = `700 23px ${FONT}`;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "left";
    ctx.fillText(it.valueText || num(value), x0 + barW + 14, y + barH / 2 + 1);
    rowY += rowH + gap;
  });
}

/* ─── Donut: dispositivos ──────────────────────────────────────────────────── */

const DONUT = { rowH: 46 };

function donutSlices(data) {
  return (data.slices || []).filter((s) => (Number(s.value) || 0) > 0);
}

function donutHeight(data) {
  return Math.max(360, 40 + donutSlices(data).length * DONUT.rowH + 20);
}

function drawDonut(ctx, data, palette) {
  const slices = donutSlices(data);
  if (!slices.length) return;
  const total = (Number(data.total) || 0) > 0 ? Number(data.total) : slices.reduce((s, x) => s + (Number(x.value) || 0), 0);
  if (!(total > 0)) return;

  const H = donutHeight(data);
  const cx = 210;
  const cy = H / 2;
  const R = Math.min(132, (H - 70) / 2);
  const rIn = R * 0.62;
  const colors = seriesColors(palette, slices.length);
  const gapAngle = slices.length > 1 ? 0.045 : 0;

  let ang = -Math.PI / 2;
  slices.forEach((s, i) => {
    const sweep = ((Number(s.value) || 0) / total) * Math.PI * 2;
    const a0 = ang + gapAngle / 2;
    const a1 = ang + sweep - gapAngle / 2;
    if (a1 > a0) {
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a1);
      ctx.arc(cx, cy, rIn, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = isOther(s.label) ? palette.neutral : colors[i];
      ctx.fill();
    }
    ang += sweep;
  });

  /* Total en el hueco central, con su rotulo en mayusculas. */
  ctx.textAlign = "center";
  ctx.fillStyle = palette.ink;
  ctx.font = `800 42px ${FONT}`;
  ctx.fillText(num(total), cx, cy - 12);
  ctx.fillStyle = palette.muted;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(String(data.centerLabel || "").toUpperCase(), cx, cy + 27);

  /* Leyenda: punto de color, categoria y cifra con su porcentaje. */
  const lx = 400;
  const lw = W - lx - 28;
  const { rowH } = DONUT;
  const startY = (H - slices.length * rowH) / 2 + rowH / 2;
  slices.forEach((s, i) => {
    const y = startY + i * rowH;
    const value = Number(s.value) || 0;
    ctx.beginPath();
    ctx.arc(lx + 9, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = isOther(s.label) ? palette.neutral : colors[i];
    ctx.fill();

    ctx.textAlign = "left";
    ctx.font = `600 24px ${FONT}`;
    ctx.fillStyle = palette.ink;
    ctx.fillText(truncate(ctx, s.label, lw - 196), lx + 30, y + 1);

    ctx.textAlign = "right";
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(`${num(value)} · ${total ? Math.round((value / total) * 100) : 0}%`, lx + lw, y + 1);
  });
}

/* ─── Punto de entrada ─────────────────────────────────────────────────────── */

const DRAWERS = {
  area: { height: () => AREA_H, draw: drawArea },
  hbar: { height: hbarHeight, draw: drawHbar },
  donut: { height: donutHeight, draw: drawDonut },
};

/**
 * Dibuja el chart de una seccion `kind: "chart"` y lo devuelve como PNG
 * (bytes + data URL), con el mismo contrato que `loadLogoPng`.
 *
 * Devuelve `null` sin canvas, sin datos o ante cualquier fallo de dibujo:
 * el documento sale sin el grafico pero con su tabla gemela, que es un
 * resultado aun util y no un error.
 */
export async function renderChartPng(section, palette) {
  const kind = section?.chartType;
  const spec = DRAWERS[kind];
  if (!section?.data || !spec || typeof document === "undefined") return null;
  try {
    const height = spec.height(section.data);
    const { canvas, ctx } = makeCanvas(W, height);
    spec.draw(ctx, section.data, palette);

    const dataUrl = canvas.toDataURL("image/png");
    const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);

    return { bytes, dataUrl, width: canvas.width, height: canvas.height, ratio: canvas.width / canvas.height };
  } catch {
    return null;
  }
}
