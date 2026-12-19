/**
 * Halftone dot field behind the home hero: a band of dots that fills in
 * towards the bottom, breathes slowly and swells under the pointer.
 * Black, dark purple and white, to match the rest of the site.
 */

import {isLight, onTheme} from './theme.ts';

type RGB = [number, number, number];

// Where the band begins, its middle, and full density.
const DARK: RGB[] = [[52, 20, 112], [109, 64, 217], [226, 216, 255]];
const LIGHT: RGB[] = [[222, 213, 250], [164, 136, 240], [91, 33, 182]];

const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

export function mountHalftone(host: HTMLElement, {bandTop = 0.02, bandFull = 0.62} = {}) {
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  const ctx = cv.getContext('2d');
  if (!ctx) return () => cv.remove();
  host.classList.add('is-on');

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0;
  let H = 0;
  let step = 0;
  let cols = 0;
  let rows = 0;
  let seed: Array<[number, number, number]> = [];
  let mx = -9999;
  let my = -9999;
  let tmx = -9999;
  let tmy = -9999;
  let raf = 0;
  let visible = true;

  const hash = (i: number, j: number) => {
    const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };

  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = host.clientWidth;
    H = host.clientHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    step = Math.max(14, Math.min(W / 1600, H / 700) * 20);
    cols = Math.ceil(W / step) + 1;
    rows = Math.ceil(H / step) + 1;
    seed = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) seed.push([hash(i, j), hash(i + 71, j + 13), hash(i + 9, j + 97)]);
  };

  const onMove = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    tmx = e.clientX - r.left;
    tmy = e.clientY - r.top;
  };
  const onLeave = () => {
    tmx = -9999;
    tmy = -9999;
  };

  const draw = (t: number) => {
    ctx.clearRect(0, 0, W, H);
    mx += (tmx - mx) * 0.12;
    my += (tmy - my) * 0.12;
    const top = H * bandTop;
    const full = H * bandFull;
    const R = step * 0.36;
    const [C0, C1, C2] = isLight() ? LIGHT : DARK;

    for (let j = 0; j < rows; j++) {
      const y = j * step + step * 0.5;
      if (y < top - step * 2) continue;
      const v = Math.min(1, Math.max(0, (y - top) / (full - top)));
      const col = v < 0.6 ? mix(C0, C1, v / 0.6) : mix(C1, C2, ((v - 0.6) / 0.4) * 0.75);
      ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;

      for (let i = 0; i < cols; i++) {
        const x = i * step + step * 0.5;
        const [a, b, c] = seed[j * cols + i];
        const wave = calm
          ? 0.7
          : 0.5 + 0.5 * Math.sin(t * (1.4 + b * 2.2) + a * 6.283 + Math.sin(t * 0.6 + i * 0.21 + j * 0.13) * 1.4);
        const keep = Math.min(1, v * 1.6 + 0.1) - a * 0.6;
        if (keep <= 0 && c > 0.08) continue;
        let s = (0.42 + 0.58 * Math.pow(wave, 1.3)) * Math.min(1, 0.5 + v * 0.6) * (keep > 0 ? 1 : 0.8);
        const dx = x - mx;
        const dy = y - my;
        s = Math.min(1.05, s + Math.exp(-(dx * dx + dy * dy) / (step * step * 22)) * 0.7);
        const r = R * s;
        if (r < 0.6) continue;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.2832);
        ctx.fill();
      }
    }
  };

  const loop = (ms: number) => {
    draw(ms / 1000);
    raf = visible && !calm ? requestAnimationFrame(loop) : 0;
  };

  size();
  const ro = new ResizeObserver(() => {
    size();
    if (!raf) draw(performance.now() / 1000);
  });
  ro.observe(host);
  onTheme(() => {
    if (!raf) draw(performance.now() / 1000);
  });
  window.addEventListener('pointermove', onMove, {passive: true});
  document.addEventListener('pointerleave', onLeave);
  // Pause while the hero is scrolled away.
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(loop);
  });
  io.observe(host);
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    window.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerleave', onLeave);
    cv.remove();
  };
}
