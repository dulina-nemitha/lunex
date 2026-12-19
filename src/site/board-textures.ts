/**
 * Procedural print textures for the 3D counter board (the L-stand).
 *
 * The front of the stand's upright panel gets two canvases:
 *  - `color`: what you see (sRGB).
 *  - `data`:  surface detail packed the way three.js samples it:
 *             R = bump height, G = roughness, B = metalness.
 *
 * Everything is drawn in panel space: the canvas is the 120 × 150 mm panel,
 * so 1 mm = canvas.width / 120 px, measured from the top-left corner.
 */

export type DesignId = 'custom' | 'review';
export type ColourId = 'black' | 'white';

export interface BoardText {
  /** Business name printed on the board. */
  name: string;
  /** Second line under the name (custom board only). */
  title: string;
  /** Handle encoded in the QR code. */
  handle: string;
}

export interface SideCanvases {
  color: HTMLCanvasElement;
  data: HTMLCanvasElement;
}

/** Panel, sheet thickness and foot depth in millimetres. */
export const BOARD_MM = {w: 120, h: 150, r: 9, t: 3, foot: 64};

/** Body colour and finish of the acrylic sheet itself (edges and foot). */
export const BODY: Record<ColourId, {color: string; roughness: number; clearcoat: number}> = {
  black: {color: '#0d0d10', roughness: 0.62, clearcoat: 0.25},
  white: {color: '#f1f0ee', roughness: 0.5, clearcoat: 0.35},
};

/* ---------- small helpers ---------- */

const rgb = (r: number, g: number, b: number) => `rgb(${r | 0},${g | 0},${b | 0})`;
/** Packs bump (0–1), roughness (0–1) and metalness (0–1) into one CSS colour. */
const surf = (bump: number, rough: number, metal: number) => rgb(bump * 255, rough * 255, metal * 255);

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

/** Deterministic PRNG so the contours look the same on every visit. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 2D value noise with smooth interpolation. */
function makeNoise2(seed: number) {
  const rand = mulberry32(seed);
  const N = 256;
  const perm = new Uint8Array(N * 2);
  const vals = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    perm[i] = i;
    vals[i] = rand();
  }
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < N; i++) perm[N + i] = perm[i];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const at = (x: number, y: number) => vals[perm[(perm[x & 255] + y) & 255]];
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = fade(x - xi);
    const yf = fade(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * xf;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * xf;
    return a + (b - a) * yf;
  };
}

/** Draws `img` filled with a flat colour, keeping only its alpha. */
function tinted(img: CanvasImageSource, w: number, h: number, color: string): HTMLCanvasElement {
  const [c, ctx] = canvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  ctx.drawImage(img, 0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

let logoPromise: Promise<HTMLImageElement | null> | null = null;
function loadLogo(): Promise<HTMLImageElement | null> {
  if (!logoPromise) {
    logoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = '/assets/lunex-logo.png';
    });
  }
  return logoPromise;
}

async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load('700 64px Inter'),
      document.fonts.load('600 64px Inter'),
      document.fonts.load('500 64px Inter'),
      document.fonts.load('400 64px Inter'),
    ]);
  } catch {
    /* fall back to the system sans */
  }
}

/** QR modules for `text`, using the qrcodejs build the site already loads. */
function qrMatrix(text: string): boolean[][] | null {
  const QR = (window as unknown as {QRCode?: any}).QRCode;
  if (!QR) return null;
  try {
    const holder = document.createElement('div');
    const q = new QR(holder, {text, width: 64, height: 64, correctLevel: QR.CorrectLevel ? QR.CorrectLevel.M : 0});
    const model = q._oQRCode;
    if (!model || typeof model.getModuleCount !== 'function') return null;
    const n = model.getModuleCount();
    const rows: boolean[][] = [];
    for (let r = 0; r < n; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < n; c++) row.push(model.isDark(r, c));
      rows.push(row);
    }
    return rows;
  } catch {
    return null;
  }
}

async function qrReady() {
  for (let i = 0; i < 20 && !(window as unknown as {QRCode?: unknown}).QRCode; i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
}

function setFont(ctx: CanvasRenderingContext2D, weight: number, px: number, spacing = 0) {
  ctx.font = `${weight} ${px}px Inter, "Segoe UI", system-ui, sans-serif`;
  (ctx as CanvasRenderingContext2D & {letterSpacing?: string}).letterSpacing = `${spacing}px`;
}

/** Shrinks the font until `text` fits in `maxW`; returns the size used. */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, px: number, maxW: number, spacing = 0) {
  let size = px;
  setFont(ctx, weight, size, spacing);
  while (size > px * 0.45 && ctx.measureText(text).width > maxW) {
    size -= 2;
    setFont(ctx, weight, size, spacing);
  }
  return size;
}

/** Paints the same shape on the colour and data canvases. */
function both(
  cc: CanvasRenderingContext2D,
  dc: CanvasRenderingContext2D,
  color: string,
  data: string,
  draw: (ctx: CanvasRenderingContext2D, fill: string) => void,
) {
  draw(cc, color);
  draw(dc, data);
}

/* ---------- pieces of the print ---------- */

const contourCache = new Map<string, HTMLCanvasElement>();

/**
 * Topographic contour lines, like the custom board's background print.
 * Iso-lines of a smooth noise field, drawn a constant width by dividing the
 * distance to the nearest level by the field's gradient.
 */
function contours(w: number, h: number, line: string): HTMLCanvasElement {
  const key = `${w}x${h}:${line}`;
  const hit = contourCache.get(key);
  if (hit) return hit;
  const sw = 600;
  const sh = Math.round((sw * h) / w);
  const noise = makeNoise2(7);
  const field = (x: number, y: number) => {
    const u = x / 150;
    const v = y / 150;
    return noise(u, v) * 0.7 + noise(u * 2.1 + 9, v * 2.1 + 3) * 0.3;
  };
  const levels = 14;
  const [small, sctx] = canvas(sw, sh);
  const img = sctx.createImageData(sw, sh);
  const [lr, lg, lb, la] = parseRgba(line);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const f = field(x, y) * levels;
      const gx = (field(x + 1, y) - field(x - 1, y)) * 0.5 * levels;
      const gy = (field(x, y + 1) - field(x, y - 1)) * 0.5 * levels;
      const g = Math.hypot(gx, gy) || 1e-6;
      const d = Math.abs(f - Math.round(f)) / g; // px to the nearest contour
      const a = Math.max(0, 1 - Math.max(0, d - 0.35) / 0.7);
      const i = (y * sw + x) * 4;
      img.data[i] = lr;
      img.data[i + 1] = lg;
      img.data[i + 2] = lb;
      img.data[i + 3] = a * la * 255;
    }
  }
  sctx.putImageData(img, 0, 0);
  const [c, ctx] = canvas(w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, w, h);
  contourCache.set(key, c);
  return c;
}

function parseRgba(css: string): [number, number, number, number] {
  const m = css.match(/[\d.]+/g)?.map(Number) ?? [255, 255, 255, 1];
  return [m[0], m[1], m[2], m[3] ?? 1];
}

const brushCache = new Map<string, HTMLCanvasElement>();

/** Brushed aluminium for the QR plate and the "powered by" plate. */
function brushed(w: number, h: number): HTMLCanvasElement {
  const key = `${w}x${h}`;
  const hit = brushCache.get(key);
  if (hit) return hit;
  const [c, ctx] = canvas(Math.max(1, w), Math.max(1, h));
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#d9dadd');
  g.addColorStop(0.45, '#b9bbbf');
  g.addColorStop(1, '#cfd0d3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const rand = mulberry32(3);
  for (let y = 0; y < h; y++) {
    ctx.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '40,42,46'},${0.04 + rand() * 0.06})`;
    ctx.fillRect(0, y, w, 1);
  }
  brushCache.set(key, c);
  return c;
}

/** The contactless symbol: four widening arcs. */
function contactless(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, stroke: string) {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineCap = 'round';
  ctx.lineWidth = size * 0.09;
  for (let i = 0; i < 4; i++) {
    const r = size * (0.16 + i * 0.2);
    ctx.beginPath();
    ctx.arc(x - size * 0.35, y, r, -Math.PI / 4, Math.PI / 4);
    ctx.stroke();
  }
  ctx.restore();
}

/** A phone outline, optionally with a QR on screen or waves beside it. */
function phoneIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, h: number, stroke: string, kind: 'tap' | 'scan') {
  const w = h * 0.56;
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.fillStyle = stroke;
  ctx.lineWidth = h * 0.06;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h * 0.12);
  ctx.stroke();
  // hand: a thumb hooking round the lower-left edge
  ctx.beginPath();
  ctx.moveTo(cx - w / 2 - h * 0.1, cy + h * 0.55);
  ctx.quadraticCurveTo(cx - w / 2 - h * 0.12, cy + h * 0.15, cx - w / 2 + h * 0.06, cy + h * 0.05);
  ctx.stroke();
  if (kind === 'scan') {
    const q = w * 0.5;
    const s = q / 5;
    const qx = cx - q / 2;
    const qy = cy - q / 2 - h * 0.04;
    const rand = mulberry32(11);
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 5; c++) if ((r === 0 || c === 0 || rand() > 0.45) && !(r > 2 && c > 2 && rand() > 0.5)) ctx.fillRect(qx + c * s, qy + r * s, s * 0.9, s * 0.9);
  } else {
    contactless(ctx, cx - w * 0.95, cy - h * 0.18, h * 0.42, stroke);
  }
  ctx.restore();
}

/** A five-point star. */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.48 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'YB';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** Draws QR modules into a square at (x, y) of side `size`. */
function drawQr(
  cc: CanvasRenderingContext2D,
  dc: CanvasRenderingContext2D,
  modules: boolean[][] | null,
  x: number,
  y: number,
  size: number,
  ink: string,
  inkData: string,
) {
  if (!modules) return;
  const n = modules.length;
  const m = size / n;
  both(cc, dc, ink, inkData, (ctx, fill) => {
    ctx.fillStyle = fill;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) if (modules[r][c]) ctx.fillRect(x + c * m, y + r * m, Math.ceil(m), Math.ceil(m));
  });
}

/* ---------- public API ---------- */

export async function drawFront(design: DesignId, colour: ColourId, text: BoardText, width: number): Promise<SideCanvases> {
  await fontsReady();
  await qrReady();
  const logo = await loadLogo();
  const W = width;
  const H = Math.round((W * BOARD_MM.h) / BOARD_MM.w);
  const mm = W / BOARD_MM.w;
  const [color, cc] = canvas(W, H);
  const [data, dc] = canvas(W, H);

  const dark = colour === 'black';
  const ink = dark ? '#f4f4f5' : '#141417';
  const inkSoft = dark ? 'rgba(244,244,245,0.62)' : 'rgba(20,20,23,0.6)';
  const body = BODY[colour];
  const printData = surf(0.56, dark ? 0.55 : 0.42, 0);
  const metalData = surf(0.6, 0.32, 1);

  // Sheet: matte acrylic, then the print on top.
  cc.fillStyle = body.color;
  cc.fillRect(0, 0, W, H);
  dc.fillStyle = surf(0.5, body.roughness, 0);
  dc.fillRect(0, 0, W, H);

  const name = text.name.trim();

  if (design === 'custom') {
    // Topographic lines across the whole panel.
    cc.drawImage(contours(W, H, dark ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.12)'), 0, 0);

    // Monogram disc.
    const mx = 24 * mm;
    const my = 24 * mm;
    const mr = 15 * mm;
    both(cc, dc, dark ? '#16161a' : '#111114', printData, (ctx, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    });
    cc.save();
    cc.lineWidth = 0.9 * mm;
    cc.strokeStyle = dark ? 'rgba(220,222,228,0.9)' : 'rgba(120,122,128,0.9)';
    cc.beginPath();
    cc.arc(mx, my, mr - 0.45 * mm, 0, Math.PI * 2);
    cc.stroke();
    cc.restore();
    dc.save();
    dc.lineWidth = 0.9 * mm;
    dc.strokeStyle = metalData;
    dc.beginPath();
    dc.arc(mx, my, mr - 0.45 * mm, 0, Math.PI * 2);
    dc.stroke();
    dc.restore();
    both(cc, dc, '#f4f4f5', printData, (ctx, fill) => {
      ctx.fillStyle = fill;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      fitText(ctx, initials(name), 500, 13 * mm, mr * 1.4, -0.4 * mm);
      ctx.fillText(initials(name), mx, my + 0.6 * mm);
    });

    // Brand name, right-aligned, first word bright and the rest softer.
    const right = 108 * mm;
    const maxW = right - 44 * mm;
    const label = (name || 'Your Brand').toUpperCase();
    const size = fitText(cc, label, 700, 8.6 * mm, maxW);
    const words = label.split(' ');
    const first = words[0];
    const rest = words.length > 1 ? ' ' + words.slice(1).join(' ') : '';
    for (const ctx of [cc, dc]) {
      setFont(ctx, 700, size);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    const total = cc.measureText(first + rest).width;
    const x0 = right - total;
    const by = 23 * mm;
    cc.fillStyle = ink;
    cc.fillText(first, x0, by);
    cc.fillStyle = dark ? '#a9abb1' : '#5d5f66';
    cc.fillText(rest, x0 + cc.measureText(first).width, by);
    dc.fillStyle = printData;
    dc.fillText(first + rest, x0, by);

    const sub = (text.title.trim() || 'Custom NFC Board').toUpperCase();
    both(cc, dc, inkSoft, printData, (ctx, fill) => {
      ctx.fillStyle = fill;
      ctx.textAlign = 'right';
      fitText(ctx, sub, 400, 4.3 * mm, maxW, 0.35 * mm);
      ctx.fillText(sub, right, 30 * mm);
    });

    // Brushed QR plate with the code engraved into it.
    const qx = 15 * mm;
    const qy = 52 * mm;
    const qs = 46 * mm;
    cc.save();
    cc.beginPath();
    cc.roundRect(qx, qy, qs, qs, 3.2 * mm);
    cc.clip();
    cc.drawImage(brushed(Math.round(qs), Math.round(qs)), qx, qy);
    cc.restore();
    dc.fillStyle = metalData;
    dc.beginPath();
    dc.roundRect(qx, qy, qs, qs, 3.2 * mm);
    dc.fill();
    drawQr(cc, dc, qrMatrix(`https://lunexnfc.com/${text.handle}`), qx + 4 * mm, qy + 4 * mm, qs - 8 * mm, '#16171a', surf(0.48, 0.7, 0.1));

    // Tap … or … Scan
    const cx = 86 * mm;
    for (const [ctx, fill] of [
      [cc, ink],
      [dc, printData],
    ] as const) {
      phoneIcon(ctx, cx - 9 * mm, 64 * mm, 11 * mm, fill, 'tap');
      phoneIcon(ctx, cx - 9 * mm, 89 * mm, 11 * mm, fill, 'scan');
      ctx.fillStyle = fill;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      setFont(ctx, 700, 4.2 * mm, 0.2 * mm);
      ctx.fillText('TAP', cx + 0.5 * mm, 64 * mm);
      ctx.fillText('SCAN', cx + 0.5 * mm, 89 * mm);
      setFont(ctx, 500, 3.2 * mm);
      ctx.textAlign = 'center';
      ctx.fillText('or', cx, 76.5 * mm);
      ctx.fillRect(cx - 12 * mm, 76.4 * mm, 8 * mm, 0.35 * mm);
      ctx.fillRect(cx + 4 * mm, 76.4 * mm, 8 * mm, 0.35 * mm);
    }

    // "powered by LUNEX" plate.
    const px = 26 * mm;
    const py = 121 * mm;
    const pw = 76 * mm;
    const ph = 17 * mm;
    cc.save();
    cc.beginPath();
    cc.roundRect(px, py, pw, ph, 2.4 * mm);
    cc.clip();
    cc.drawImage(brushed(Math.round(pw), Math.round(ph)), px, py);
    cc.restore();
    dc.fillStyle = metalData;
    dc.beginPath();
    dc.roundRect(px, py, pw, ph, 2.4 * mm);
    dc.fill();
    both(cc, dc, '#2a2b30', surf(0.5, 0.6, 0.2), (ctx, fill) => {
      ctx.fillStyle = fill;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      setFont(ctx, 500, 2.8 * mm);
      ctx.fillText('powered by', px + pw / 2, py + 4.4 * mm);
    });
    if (logo) {
      const lh = 6.4 * mm;
      const lw = (logo.width / logo.height) * lh;
      cc.drawImage(tinted(logo, lw, lh, '#26272c'), px + pw / 2 - lw / 2, py + 7.6 * mm);
      dc.drawImage(tinted(logo, lw, lh, surf(0.5, 0.6, 0.2)), px + pw / 2 - lw / 2, py + 7.6 * mm);
    }
  } else {
    // Google review board.
    const cx = W / 2;
    if (name) {
      both(cc, dc, inkSoft, printData, (ctx, fill) => {
        ctx.fillStyle = fill;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        fitText(ctx, name.toUpperCase(), 600, 3.6 * mm, 90 * mm, 0.4 * mm);
        ctx.fillText(name.toUpperCase(), cx, 11 * mm);
      });
    }
    both(cc, dc, ink, printData, (ctx, fill) => {
      ctx.fillStyle = fill;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      setFont(ctx, 500, 8 * mm, -0.1 * mm);
      ctx.fillText('Review Us On', cx, 21 * mm);
    });

    // The four-colour ring.
    const ry = 63 * mm;
    const rr = 33 * mm;
    const ring = [
      ['#4285F4', Math.PI * 0.75, Math.PI * 1.5],
      ['#EA4335', Math.PI * 1.5, Math.PI * 2],
      ['#FBBC05', 0, Math.PI * 0.5],
      ['#34A853', Math.PI * 0.5, Math.PI * 0.75],
    ] as const;
    for (const [col, a0, a1] of ring) {
      cc.strokeStyle = col;
      dc.strokeStyle = printData;
      for (const ctx of [cc, dc]) {
        ctx.lineWidth = 2.1 * mm;
        ctx.beginPath();
        ctx.arc(cx, ry, rr, a0, a1);
        ctx.stroke();
      }
    }

    for (const [ctx, fill] of [
      [cc, ink],
      [dc, printData],
    ] as const) {
      phoneIcon(ctx, cx + 1 * mm, 45 * mm, 13 * mm, fill, 'tap');
      ctx.fillStyle = fill;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      setFont(ctx, 600, 3.2 * mm);
      ctx.fillText('NFC', cx + 6 * mm, 39.5 * mm);
      ctx.textAlign = 'center';
      setFont(ctx, 500, 4.6 * mm, 0.1 * mm);
      ctx.fillText('TAP HERE', cx, 62 * mm);
    }

    // Wordmark in the four brand colours.
    const word = [
      ['G', '#4285F4'],
      ['o', '#EA4335'],
      ['o', '#FBBC05'],
      ['g', '#4285F4'],
      ['l', '#34A853'],
      ['e', '#EA4335'],
    ];
    setFont(cc, 500, 12.5 * mm, -0.3 * mm);
    setFont(dc, 500, 12.5 * mm, -0.3 * mm);
    const full = word.map((w) => w[0]).join('');
    let x = cx - cc.measureText(full).width / 2;
    for (const [ch, col] of word) {
      for (const [ctx, fill] of [
        [cc, col],
        [dc, printData],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(ch, x, 80 * mm);
      }
      x += cc.measureText(ch).width;
    }

    // Five stars and the colour bar.
    for (let i = 0; i < 5; i++) {
      const sx = cx + (i - 2) * 12.5 * mm;
      cc.fillStyle = '#F6A623';
      dc.fillStyle = printData;
      star(cc, sx, 116 * mm, 5 * mm);
      star(dc, sx, 116 * mm, 5 * mm);
    }
    const bars = ['#EA4335', '#34A853', '#4285F4', '#FBBC05'];
    const bx = 18 * mm;
    const bw = (84 * mm) / 4;
    bars.forEach((col, i) => {
      cc.fillStyle = col;
      cc.fillRect(bx + i * bw, 128 * mm, bw + 1, 1.5 * mm);
    });
    dc.fillStyle = printData;
    dc.fillRect(bx, 128 * mm, bw * 4, 1.5 * mm);

    // Small QR backup bottom-right.
    const qs = 11 * mm;
    cc.fillStyle = dark ? '#f4f4f5' : '#ffffff';
    cc.fillRect(W - 19 * mm, 134 * mm, qs + 3 * mm, qs + 3 * mm);
    drawQr(cc, dc, qrMatrix(`https://lunexnfc.com/${text.handle}`), W - 17.5 * mm, 135.5 * mm, qs, '#141417', printData);
    if (logo) {
      const lh = 3.6 * mm;
      const lw = (logo.width / logo.height) * lh;
      cc.drawImage(tinted(logo, lw, lh, dark ? 'rgba(244,244,245,0.55)' : 'rgba(20,20,23,0.5)'), 14 * mm, 139.5 * mm);
    }
  }

  return {color, data};
}

/** The back of the panel: bare sheet with a small maker's mark. */
export async function drawBack(colour: ColourId, width: number): Promise<SideCanvases> {
  await fontsReady();
  const logo = await loadLogo();
  const W = width >> 1;
  const H = Math.round((W * BOARD_MM.h) / BOARD_MM.w);
  const mm = W / BOARD_MM.w;
  const [color, cc] = canvas(W, H);
  const [data, dc] = canvas(W, H);
  const body = BODY[colour];
  cc.fillStyle = body.color;
  cc.fillRect(0, 0, W, H);
  dc.fillStyle = surf(0.5, body.roughness, 0);
  dc.fillRect(0, 0, W, H);
  const dark = colour === 'black';
  if (logo) {
    const lh = 5 * mm;
    const lw = (logo.width / logo.height) * lh;
    cc.drawImage(tinted(logo, lw, lh, dark ? 'rgba(244,244,245,0.28)' : 'rgba(20,20,23,0.28)'), W / 2 - lw / 2, H - 22 * mm);
  }
  cc.fillStyle = dark ? 'rgba(244,244,245,0.25)' : 'rgba(20,20,23,0.3)';
  cc.textAlign = 'center';
  setFont(cc, 500, 2.8 * mm, 0.2 * mm);
  cc.fillText('NFC INSIDE · LUNEXNFC.COM', W / 2, H - 11 * mm);
  return {color, data};
}
