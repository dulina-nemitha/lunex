/**
 * Light / dark switch for the marketing pages. Dark is the default; the
 * choice is remembered. partials/head.html applies it before first paint,
 * and main.js adds `site-off` to <html> while a card or the portal is showing,
 * which keeps the light palette in site.css away from them.
 */
const KEY = 'lunex_site_theme';
const root = document.documentElement;

export const isLight = () => root.dataset.siteTheme === 'light';

/** Runs `fn` whenever the visitor switches theme; returns an unsubscribe. */
export function onTheme(fn: () => void) {
  document.addEventListener('site-theme', fn);
  return () => document.removeEventListener('site-theme', fn);
}

function sync() {
  const label = isLight() ? 'Switch to dark theme' : 'Switch to light theme';
  document.querySelectorAll<HTMLElement>('[data-theme-toggle]').forEach((b) => {
    b.setAttribute('aria-label', label);
    b.title = label;
  });
  const light = isLight() && !root.classList.contains('site-off');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#f5f3fa' : '#08070b');
}

export function themeSwitch() {
  document.querySelectorAll('[data-theme-toggle]').forEach((b) =>
    b.addEventListener('click', () => {
      const next = isLight() ? 'dark' : 'light';
      root.dataset.siteTheme = next;
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Private mode: the switch still works for this page.
      }
      sync();
      document.dispatchEvent(new Event('site-theme'));
    }),
  );
  new MutationObserver(sync).observe(root, {attributes: true, attributeFilter: ['class']});
  sync();
}
