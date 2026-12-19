/**
 * Small enhancements for the static marketing pages. main.js stays in charge
 * of content; everything here is optional and the pages work without it.
 *
 * - [data-halftone]  The dot field behind the home hero (halftone.ts).
 * - .ambient         Faint drifting dots behind every page (ambient.ts).
 * - [data-theme-toggle]  Light / dark switch (theme.ts).
 * - .header          Gains a bar once the page scrolls.
 * - .ladder          The reward keys press themselves one after another
 *                    until a visitor points at one.
 * - .tile-grid       Role filter for the Lunex Auto features (tiles.ts).
 */
import {mountAmbient} from './ambient.ts';
import {mountHalftone} from './halftone.ts';
import {themeSwitch} from './theme.ts';
import {enhanceTiles} from './tiles.ts';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function headerBar() {
  const header = document.querySelector<HTMLElement>('.header');
  if (!header) return;
  const sync = () => header.classList.toggle('is-scrolled', window.scrollY > 12 || document.body.classList.contains('menu-open'));
  sync();
  window.addEventListener('scroll', sync, {passive: true});
  new MutationObserver(sync).observe(document.body, {attributes: true, attributeFilter: ['class']});
}

function ladders() {
  document.querySelectorAll<HTMLElement>('.ladder').forEach((ladder) => {
    const keys = Array.from(ladder.querySelectorAll<HTMLElement>('.rung'));
    if (!keys.length) return;
    let active = 0;
    let timer = 0;
    const press = (i: number) => {
      active = i;
      keys.forEach((k, n) => k.classList.toggle('is-pressed', n === i));
    };
    const stop = () => {
      window.clearInterval(timer);
      timer = 0;
    };
    keys.forEach((k, i) => k.addEventListener('pointerenter', () => (stop(), press(i))));
    press(0);
    if (reduceMotion) return;
    new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !timer && !ladder.dataset.touched) {
          timer = window.setInterval(() => press((active + 1) % keys.length), 1800);
        } else if (!e.isIntersecting) stop();
      },
      {rootMargin: '-15% 0px'},
    ).observe(ladder);
    ladder.addEventListener('pointerenter', () => (ladder.dataset.touched = ''), {once: true});
  });
}

function boot() {
  themeSwitch();
  // index.html also serves customer cards and the portal; leave those alone.
  const landing = document.getElementById('landing-root');
  if (!landing || landing.hidden) return;
  const field = document.querySelector<HTMLElement>('[data-halftone]');
  if (field && !field.dataset.mounted) {
    field.dataset.mounted = '';
    mountHalftone(field);
  }
  // The home hero has its own, stronger dots, so the backdrop fades in below it.
  mountAmbient(landing, field ? 0 : 0.6);
  headerBar();
  ladders();
  enhanceTiles();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
