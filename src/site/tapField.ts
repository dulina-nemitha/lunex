/**
 * The home hero background: a quiet field of dots with a contactless pulse.
 *
 * A ring leaves the headline every few seconds, like the field an NFC card
 * gives off when it is tapped, and lights the dots it passes. Clicking or
 * tapping an empty part of the hero sends a ring from that spot.
 *
 * Without JS the CSS dot grid on .hero-field stays (site.css); this canvas
 * replaces it once it has drawn its first frame.
 */

type Ring = {x: number; y: number; t0: number; power: number};

const GAP = 26; // px between dots
const SPEED = 240; // ring speed, px/s
const BAND = 34; // half-width of the lit band, px
const EVERY = 3400; // ms between automatic rings
const BASE = 0.13; // alpha of a resting dot
const LIFT = 0.75; // extra alpha at the crest of a ring
const QUIET = 150; // radius round the origin where rings stay dark (the headline)

export function mountTapField(host: HTMLElement, origin: () => {x: number; y: number}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  host.appendChild(canvas);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let xs = new Float32Array(0);
  let ys = new Float32Array(0);
  let reach = 1000;
  let o = {x: 0, y: 0};
  const rings: Ring[] = [];
  let lastAuto = -Infinity;
  let frame = 0;
  let visible = true;

  function layout() {
    const r = host.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width;
    h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const gap = w < 720 ? GAP - 4 : GAP;
    const cols = Math.ceil(w / gap) + 1;
    const rows = Math.ceil(h / gap) + 1;
    const ox = (w - (cols - 1) * gap) / 2;
    const oy = (h - (rows - 1) * gap) / 2;
    xs = new Float32Array(cols * rows);
    ys = new Float32Array(cols * rows);
    let i = 0;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        xs[i] = ox + col * gap;
        ys[i] = oy + row * gap;
        i++;
      }
    }
    o = origin();
    reach = Math.hypot(Math.max(o.x, w - o.x), Math.max(o.y, h - o.y)) * 0.9;
  }

  function draw(now: number) {
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, w, h);
    ctx!.fillStyle = '#ffffff';

    // Live rings with their current radius and fade.
    const live: {x: number; y: number; r: number; a: number; quiet: number}[] = [];
    for (const ring of rings) {
      const r = ((now - ring.t0) / 1000) * SPEED;
      const life = ring.power * (1 - r / reach);
      if (life > 0) live.push({x: ring.x, y: ring.y, r, a: life * life, quiet: ring.power === 1 ? QUIET : 0});
    }

    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      const y = ys[i];
      let k = 0;
      for (const ring of live) {
        const d = Math.hypot(x - ring.x, y - ring.y);
        const off = (d - ring.r) / BAND;
        if (off > -2.5 && off < 2.5) {
          let lit = Math.exp(-off * off) * ring.a;
          if (ring.quiet) lit *= Math.min(1, Math.max(0, (d - ring.quiet) / 120));
          k += lit;
        }
      }
      if (k > 1) k = 1;
      const s = 1.4 + k * 1.1;
      ctx!.globalAlpha = BASE + k * LIFT;
      ctx!.fillRect(x - s / 2, y - s / 2, s, s);
    }
    ctx!.globalAlpha = 1;
  }

  function tick(now: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    if (now - lastAuto > EVERY) {
      lastAuto = now;
      rings.push({x: o.x, y: o.y, t0: now, power: 1});
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      if (((now - rings[i].t0) / 1000) * SPEED > reach) rings.splice(i, 1);
    }
    draw(now);
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (reduce || frame) return;
    frame = requestAnimationFrame(tick);
  }

  layout();

  if (reduce) {
    // One still pulse, frozen part-way out.
    const now = performance.now();
    rings.push({x: o.x, y: o.y, t0: now - 1500, power: 1});
    rings.push({x: o.x, y: o.y, t0: now - 3100, power: 1});
    draw(now);
  } else {
    start();
  }
  host.classList.add('is-on');

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      layout();
      if (reduce) draw(performance.now());
    }, 120);
  });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
  }).observe(host);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) start();
  });

  // A tap on an empty part of the hero sends a smaller ring from that spot.
  if (!reduce) {
    const hero = host.parentElement;
    hero?.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('a, button, input, .stats, .hero-announce')) return;
      const r = host.getBoundingClientRect();
      rings.push({x: e.clientX - r.left, y: e.clientY - r.top, t0: performance.now(), power: 0.75});
      if (rings.length > 8) rings.shift();
    });
  }
}
