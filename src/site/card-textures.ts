/**
 * Procedural print textures for the 3D card viewer.
 *
 * Each side of a card gets two canvases:
 *  - `color`: what you see (sRGB).
 *  - `data`:  surface detail packed the way three.js samples it —
 *             R = bump height, G = roughness, B = metalness.
 *
 * Everything is drawn in card space: the canvas is the card at ISO ID-1 ratio
 * (85.6 × 53.98 mm), so 1 mm = canvas.width / 85.6 px.
 */

export type FinishId = 'pvc' | 'walnut' | 'titanium';

export interface CardText {
  name: string;
  title: string;
  /** The handle printed under the QR code and encoded in it. */
  handle: string;
}

export interface SideCanvases {
  color: HTMLCanvasElement;
  data: HTMLCanvasElement;
}

export const CARD_MM = {w: 85.6, h: 53.98, r: 3.18};

/* ---------- small helpers ---------- */

const rgb = (r: number, g: number, b: number) => `rgb(${r | 0},${g | 0},${b | 0})`;
/** Packs bump (0–1), roughness (0–1) and metalness (0–1) into one CSS colour. */
const surf = (bump: number, rough: number, metal: number) =>
  rgb(bump * 255, rough * 255, metal * 255);

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

/** Deterministic PRNG so the wood and brushing look the same on every visit. */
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

/** 2D value noise with smooth interpolation, for wood figure. */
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

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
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

/* ---------- shared assets ---------- */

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
    const q = new QR(holder, {
      text,
      width: 64,
      height: 64,
      correctLevel: QR.CorrectLevel ? QR.CorrectLevel.M : 0,
    });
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

/** Wait briefly for the deferred qrcodejs script, in case the viewer won the race. */
async function qrReady() {
  for (let i = 0; i < 20 && !(window as unknown as {QRCode?: unknown}).QRCode; i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
}

/* ---------- material base layers (cached per size) ---------- */

const baseCache = new Map<string, HTMLCanvasElement>();

/** Flat-sawn walnut: long wavy grain lines, darker latewood, a little figure. */
function walnutSmall(): HTMLCanvasElement {
  const key = 'walnut:src';
  const hit = baseCache.get(key);
  if (hit) return hit;
  const sw = 1024;
  const sh = Math.round((sw * CARD_MM.h) / CARD_MM.w);
  const [c, ctx] = canvas(sw, sh);
  const img = ctx.createImageData(sw, sh);
  const n1 = makeNoise2(7);
  const n2 = makeNoise2(19);
  const n3 = makeNoise2(41);
  const rand = mulberry32(3);
  // American black walnut: chocolate heartwood with darker growth lines
  const light = [138, 88, 52];
  const dark = [70, 40, 22];
  const pore = [46, 26, 14];
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const u = x / sw;
      const v = y / sh;
      // Slow drift bends the growth lines into shallow cathedral arches.
      const warp = n1(u * 1.1 + 3, v * 0.8) * 3.2 + n2(u * 4, v * 9) * 0.22;
      const g = (((v * 13 + warp) % 1) + 1) % 1;
      // Growth ring: a gradual darkening through the year, then a crisp edge.
      const late = smooth(0.35, 0.92, g) * (1 - smooth(0.94, 1, g));
      // Fine secondary lines inside each ring.
      const fine = smooth(0.55, 0.9, n2(u * 3 + 17, v * 160)) * 0.18;
      // Broad colour streaks of darker heartwood.
      const streak = smooth(0.4, 0.85, n3(u * 1.3, v * 5)) * 0.3;
      let t = late * 0.62 + fine + streak;
      // Open pores: short dark dashes that run along the grain.
      const poreHit = n2(u * 22 + 9, v * 520) > 0.86 ? 0.45 : 0;
      t += (rand() - 0.5) * 0.04;
      t = Math.min(1, Math.max(0, t));
      const i = (y * sw + x) * 4;
      for (let k = 0; k < 3; k++) {
        const base = light[k] + (dark[k] - light[k]) * t;
        img.data[i + k] = base + (pore[k] - base) * poreHit;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  baseCache.set(key, c);
  return c;
}

function walnutBase(w: number, h: number): HTMLCanvasElement {
  return upscaled('walnut', walnutSmall(), w, h);
}

/**
 * Brushed metal streaks along the long side. Returned as a grey canvas where
 * brighter = rougher; used for both the colour variation and roughness.
 */
function brushedSmall(h: number): HTMLCanvasElement {
  const key = `brushed:src:${h}`;
  const hit = baseCache.get(key);
  if (hit) return hit;
  // Streaks only vary across rows, so a narrow canvas stretched wide is enough.
  const sw = 256;
  const [c, ctx] = canvas(sw, h);
  const img = ctx.createImageData(sw, h);
  const rand = mulberry32(11);
  const rowVal = new Float32Array(h);
  for (let y = 0; y < h; y++) rowVal[y] = rand();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < sw; x++) {
      // each row drifts slightly along its length so streaks are not perfect lines
      const drift = Math.sin((x / sw) * Math.PI * 2 + y * 0.37) * 0.05;
      const v = Math.min(1, Math.max(0, 0.5 + (rowVal[y] - 0.5) * 0.7 + (rand() - 0.5) * 0.3 + drift));
      const i = (y * sw + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  baseCache.set(key, c);
  return c;
}

function brushedBase(w: number, h: number): HTMLCanvasElement {
  return upscaled('brushed', brushedSmall(h), w, h);
}

/** `src` stretched to w×h, cached. */
function upscaled(name: string, src: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  const key = `${name}:${w}x${h}`;
  const hit = baseCache.get(key);
  if (hit) return hit;
  const [out, octx] = canvas(w, h);
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(src, 0, 0, w, h);
  baseCache.set(key, out);
  return out;
}

/**
 * A data layer derived pixel by pixel from a grey/colour source: `fn` gets the
 * source luminance (0–1) and returns [bump, roughness, metalness].
 */
function derived(
  name: string,
  src: HTMLCanvasElement,
  w: number,
  h: number,
  fn: (lum: number) => [number, number, number],
): HTMLCanvasElement {
  const key = `${name}:data`;
  let small = baseCache.get(key);
  if (!small) {
    const sctx = src.getContext('2d')!;
    const pix = sctx.getImageData(0, 0, src.width, src.height);
    const [c, ctx] = canvas(src.width, src.height);
    const out = ctx.createImageData(src.width, src.height);
    for (let i = 0; i < pix.data.length; i += 4) {
      const lum = (pix.data[i] * 0.2126 + pix.data[i + 1] * 0.7152 + pix.data[i + 2] * 0.0722) / 255;
      const [b, r, m] = fn(lum);
      out.data[i] = b * 255;
      out.data[i + 1] = r * 255;
      out.data[i + 2] = m * 255;
      out.data[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    small = c;
    baseCache.set(key, small);
  }
  return upscaled(key, small, w, h);
}

/* ---------- print layout ---------- */

interface Ink {
  /** colour layer fill */
  color: string;
  /** data layer fill: bump, roughness, metalness */
  data: string;
}

interface FinishStyle {
  ink: Ink;
  /** a second, quieter ink for the subtitle and small print */
  inkSoft: Ink;
  /** gloss/emboss motif only visible in reflections (spot UV), PVC only */
  spot?: Ink;
  baseColor: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  baseData: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  /** QR plate: PVC prints a white plate; engraved finishes etch the modules directly */
  qrPlate?: {color: string; data: string};
  qrDark: Ink;
}

const STYLES: Record<FinishId, FinishStyle> = {
  pvc: {
    // UV-printed white ink, a touch glossier and raised over the matte laminate
    ink: {color: '#eceaea', data: surf(0.62, 0.46, 0)},
    inkSoft: {color: '#9d9c9f', data: surf(0.6, 0.5, 0)},
    spot: {color: '#18181b', data: surf(0.75, 0.16, 0)},
    baseColor: (ctx, w, h) => {
      ctx.fillStyle = '#141416';
      ctx.fillRect(0, 0, w, h);
    },
    baseData: (ctx, w, h) => {
      ctx.fillStyle = surf(0.5, 0.66, 0);
      ctx.fillRect(0, 0, w, h);
    },
    qrPlate: {color: '#f2f1ef', data: surf(0.62, 0.42, 0)},
    qrDark: {color: '#141416', data: surf(0.62, 0.42, 0)},
  },
  walnut: {
    // laser-burnt: dark, rough and recessed
    ink: {color: '#1a0e07', data: surf(0.18, 0.96, 0)},
    inkSoft: {color: '#26150b', data: surf(0.25, 0.94, 0)},
    baseColor: (ctx, w, h) => ctx.drawImage(walnutBase(w, h), 0, 0, w, h),
    baseData: (ctx, w, h) => {
      // oiled walnut: darker latewood and pores sit lower and read rougher
      const data = derived('walnut', walnutSmall(), w, h, (lum) => {
        const t = Math.min(1, Math.max(0, (lum - 0.12) / 0.32));
        return [0.5 + t * 0.08, 0.72 - t * 0.14, 0];
      });
      ctx.drawImage(data, 0, 0, w, h);
    },
    qrDark: {color: '#1a0e07', data: surf(0.18, 0.96, 0)},
  },
  titanium: {
    // fibre-laser annealing: near-black oxide, matte, no longer reads as bare metal
    ink: {color: '#111113', data: surf(0.34, 0.72, 0.04)},
    inkSoft: {color: '#18181a', data: surf(0.36, 0.7, 0.06)},
    baseColor: (ctx, w, h) => {
      ctx.fillStyle = '#9c9fa3';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.1;
      ctx.drawImage(brushedBase(w, h), 0, 0, w, h);
      ctx.globalAlpha = 1;
    },
    baseData: (ctx, w, h) => {
      // roughness 0.22–0.40 following the brushing, full metalness
      const data = derived('brushed', brushedSmall(h), w, h, (v) => [0.5 + v * 0.02, 0.24 + v * 0.1, 1]);
      ctx.drawImage(data, 0, 0, w, h);
    },
    qrDark: {color: '#111113', data: surf(0.34, 0.72, 0.04)},
  },
};

/** Calls `draw` twice: once on the colour layer with `ink.color`, once on the data layer with `ink.data`. */
function both(
  cc: CanvasRenderingContext2D,
  dc: CanvasRenderingContext2D,
  ink: Ink,
  draw: (ctx: CanvasRenderingContext2D, fill: string) => void,
) {
  draw(cc, ink.color);
  draw(dc, ink.data);
}

/** The contactless symbol: a dot-free set of four widening arcs. */
function contactless(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string) {
  ctx.save();
  ctx.strokeStyle = fill;
  ctx.lineCap = 'round';
  ctx.lineWidth = size * 0.085;
  for (let i = 0; i < 4; i++) {
    const r = size * (0.16 + i * 0.2);
    ctx.beginPath();
    ctx.arc(x - size * 0.35, y, r, -Math.PI / 4, Math.PI / 4);
    ctx.stroke();
  }
  ctx.restore();
}

function setFont(ctx: CanvasRenderingContext2D, weight: number, px: number) {
  ctx.font = `${weight} ${px}px Inter, "Segoe UI", system-ui, sans-serif`;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, px: number, maxW: number) {
  let size = px;
  setFont(ctx, weight, size);
  while (size > px * 0.5 && ctx.measureText(text).width > maxW) {
    size -= 2;
    setFont(ctx, weight, size);
  }
  return size;
}

/* ---------- public API ---------- */

export async function drawFront(finish: FinishId, text: CardText, width: number): Promise<SideCanvases> {
  await fontsReady();
  const logo = await loadLogo();
  const W = width;
  const H = Math.round((W * CARD_MM.h) / CARD_MM.w);
  const mm = W / CARD_MM.w;
  const s = STYLES[finish];
  const [color, cc] = canvas(W, H);
  const [data, dc] = canvas(W, H);
  s.baseColor(cc, W, H);
  s.baseData(dc, W, H);

  const margin = 6.4 * mm;

  // Spot-UV motif: large concentric arcs bleeding off the right edge.
  // Same colour as the card, so you only see it when light rakes across.
  if (s.spot) {
    both(cc, dc, s.spot, (ctx, fill) => {
      ctx.save();
      ctx.strokeStyle = fill;
      ctx.lineWidth = 1.1 * mm;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(W * 0.6, H * 0.5, (14 + i * 7) * mm, -Math.PI / 3.2, Math.PI / 3.2);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  // Wordmark, top left
  if (logo) {
    const lh = 5.6 * mm;
    const lw = (logo.width / logo.height) * lh;
    both(cc, dc, s.ink, (ctx, fill) => ctx.drawImage(tinted(logo, lw, lh, fill), margin, margin));
  }

  // Contactless mark, top right
  both(cc, dc, s.ink, (ctx, fill) => contactless(ctx, W - margin - 1.5 * mm, margin + 2.8 * mm, 7 * mm, fill));

  // Name + role, bottom left
  const name = text.name.trim() || 'Your Name';
  const title = text.title.trim() || 'Personal Profile';
  const maxW = W - margin * 2;
  const nameSize = fitText(cc, name, 600, 5.2 * mm, maxW);
  const titleSize = fitText(cc, title, 400, 2.7 * mm, maxW);
  both(cc, dc, s.ink, (ctx, fill) => {
    setFont(ctx, 600, nameSize);
    ctx.fillStyle = fill;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(name, margin, H - margin - titleSize * 1.55);
  });
  both(cc, dc, s.inkSoft, (ctx, fill) => {
    setFont(ctx, 400, titleSize);
    ctx.fillStyle = fill;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(title, margin, H - margin);
  });

  return {color, data};
}

export async function drawBack(finish: FinishId, text: CardText, width: number): Promise<SideCanvases> {
  await fontsReady();
  await qrReady();
  const W = width;
  const H = Math.round((W * CARD_MM.h) / CARD_MM.w);
  const mm = W / CARD_MM.w;
  const s = STYLES[finish];
  const [color, cc] = canvas(W, H);
  const [data, dc] = canvas(W, H);
  s.baseColor(cc, W, H);
  s.baseData(dc, W, H);

  const handle = (text.handle || 'yourname').toLowerCase();
  const url = `https://lunexnfc.com/${handle}`;
  const margin = 6.4 * mm;
  const qrSize = 30 * mm;
  const qx = W - margin - qrSize;
  const qy = (H - qrSize) / 2;

  // QR: a printed plate on PVC, etched straight into wood and metal
  const matrix = qrMatrix(url);
  if (s.qrPlate) {
    const pad = 2.2 * mm;
    both(cc, dc, {color: s.qrPlate.color, data: s.qrPlate.data}, (ctx, fill) => {
      ctx.fillStyle = fill;
      roundRectPath(ctx, qx - pad, qy - pad, qrSize + pad * 2, qrSize + pad * 2, 2.4 * mm);
      ctx.fill();
    });
  }
  if (matrix) {
    const n = matrix.length;
    const cell = qrSize / n;
    both(cc, dc, s.qrDark, (ctx, fill) => {
      ctx.fillStyle = fill;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          // +0.5px overlap so neighbouring modules don't show hairline seams
          if (matrix[r][c]) ctx.fillRect(qx + c * cell, qy + r * cell, cell + 0.5, cell + 0.5);
        }
      }
    });
  }

  // Left column: prompt + url
  const left = margin;
  const colW = qx - margin * 2;
  both(cc, dc, s.ink, (ctx, fill) => contactless(ctx, left + 3 * mm, margin + 3.4 * mm, 7 * mm, fill));
  both(cc, dc, s.ink, (ctx, fill) => {
    setFont(ctx, 600, fitText(ctx, 'Tap or scan', 600, 4.4 * mm, colW));
    ctx.fillStyle = fill;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Tap or scan', left, H / 2 + 1 * mm);
  });
  both(cc, dc, s.inkSoft, (ctx, fill) => {
    setFont(ctx, 400, 2.5 * mm);
    ctx.fillStyle = fill;
    ctx.fillText('to save my contact', left, H / 2 + 5.4 * mm);
    setFont(ctx, 500, fitText(ctx, `lunexnfc.com/${handle}`, 500, 2.4 * mm, colW));
    ctx.fillText(`lunexnfc.com/${handle}`, left, H - margin);
  });

  return {color, data};
}

/** Colour and surface of the card's edge (the 0.8 mm side wall). */
export const EDGE: Record<FinishId, {color: string; roughness: number; metalness: number}> = {
  pvc: {color: '#0f0f11', roughness: 0.55, metalness: 0},
  walnut: {color: '#6b4429', roughness: 0.78, metalness: 0},
  titanium: {color: '#c2c4c7', roughness: 0.16, metalness: 1},
};

/** Real-world thickness in mm. */
export const THICKNESS: Record<FinishId, number> = {
  pvc: 0.76,
  walnut: 1.1,
  titanium: 0.8,
};
