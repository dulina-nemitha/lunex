/**
 * The quiet backdrop behind every marketing page: the hero's halftone dots,
 * much smaller and fainter, drifting in slow patches. It sits still behind
 * the content while the page scrolls and firms up a little near the pointer.
 */
import {isLight, onTheme} from './theme.ts';

const STEP = 26;
const REACH = 150; // px around the pointer
const FRAME = 1000 / 30;
const LEVELS = 8; // dots are batched by strength, one fill per level

/** @param rest How visible the field is at the very top of the page, 0 to 1. */
export function mountAmbient(root: HTMLElement, rest = 1) {
  const cv = document.createElement('canvas');
  cv.className = 'ambient';
  cv.setAttribute('aria-hidden', 'true');
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  root.prepend(cv);

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0;
  let H = 0;
  let mx = -9999;
  let my = -9999;
  let last = 0;

  const draw = (t: number) => {
    ctx.clearRect(0, 0, W, H);
    const paths = Array.from({length: LEVELS}, () => new Path2D());
    for (let y = STEP / 2; y < H; y += STEP) {
      for (let x = STEP / 2; x < W; x += STEP) {
        // Three slow waves make soft patches with empty space between them.
        const n =
          Math.sin(x * 0.0042 + t * 0.11) +
          Math.sin(y * 0.0061 - t * 0.09 + x * 0.0018) +
          Math.sin((x - y) * 0.0035 + t * 0.07);
        const d2 = (x - mx) ** 2 + (y - my) ** 2;
        const near = d2 < REACH * REACH * 4 ? Math.exp(-d2 / (REACH * REACH * 0.5)) * 0.55 : 0;
        const s = Math.min(1, Math.max(0, (n + 0.5) / 3.2) + near);
        if (s < 0.06) continue;
        const r = 0.7 + s * 1.3;
        const p = paths[Math.min(LEVELS - 1, Math.floor(s * LEVELS))];
        p.moveTo(x + r, y);
        p.arc(x, y, r, 0, 6.2832);
      }
    }
    const rgb = isLight() ? '109, 64, 217' : '139, 104, 240';
    paths.forEach((p, i) => {
      ctx.fillStyle = `rgba(${rgb}, ${(0.06 + ((i + 1) / LEVELS) * 0.32).toFixed(3)})`;
      ctx.fill(p);
    });
  };

  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(last / 1000);
  };

  const fade = () => {
    const past = Math.min(1, window.scrollY / (window.innerHeight * 0.9));
    cv.style.opacity = String(rest + (1 - rest) * past);
  };

  const loop = (ms: number) => {
    requestAnimationFrame(loop);
    // The portal and cards share index.html and hide the landing root.
    if (ms - last < FRAME || root.hidden || cv.style.opacity === '0') return;
    last = ms;
    draw(ms / 1000);
  };

  size();
  fade();
  window.addEventListener('resize', size);
  onTheme(() => draw(last / 1000));
  window.addEventListener('scroll', fade, {passive: true});
  if (calm) return;
  window.addEventListener('pointermove', (e) => ((mx = e.clientX), (my = e.clientY)), {passive: true});
  document.documentElement.addEventListener('pointerleave', () => (mx = my = -9999));
  requestAnimationFrame(loop);
}
