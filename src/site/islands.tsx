/**
 * ReactBits components on the static marketing pages.
 *
 * The pages are plain HTML driven by main.js; these React "islands" mount
 * into marked elements and add the motion layer:
 *
 * - [data-tap-field]    A dot field with a contactless pulse behind the home
 *                       hero (plain canvas, src/site/tapField.ts).
 * - [data-rb-announce]  StarBorder: a light running round the announcement.
 * - [data-rb-dock]      Dock: switches the live demo phone (drives the
 *                       existing [data-demo] tabs, so main.js stays in charge).
 * - .tile and friends   SpotlightCard: a soft light that follows the pointer.
 *
 * Every island is an enhancement: without JS or WebGL the page still works.
 */
import './islands.css';

import {useEffect, useState, type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {createRoot} from 'react-dom/client';

import {enhanceTiles} from './tiles.ts';
import {mountTapField} from './tapField.ts';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Claims a host once, so a hot reload never mounts a second root on it. */
function claim(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el || el.dataset.rbMounted) return false;
  el.dataset.rbMounted = '';
  return true;
}

/* ---------------- Tap field (hero background) ---------------- */

function mountField() {
  const host = document.querySelector<HTMLElement>('[data-tap-field]');
  if (!host || !claim(host)) return;
  const headline = document.querySelector<HTMLElement>('#home .headline');
  mountTapField(host, () => {
    const box = host.getBoundingClientRect();
    if (!headline) return {x: box.width / 2, y: box.height * 0.4};
    const r = headline.getBoundingClientRect();
    return {x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top};
  });
}

/* ---------------- StarBorder ---------------- */

async function mountAnnounce() {
  const host = document.querySelector<HTMLElement>('[data-rb-announce]');
  const link = host?.querySelector<HTMLAnchorElement>('a.announce');
  if (!host || !link || !claim(host)) return;
  const {default: StarBorder} = await import('./reactbits/StarBorder.tsx');
  const href = link.getAttribute('href') || '/';
  const inner = link.innerHTML;
  createRoot(host).render(
    <StarBorder
      as="a"
      href={href}
      className="announce is-star"
      radius={14}
      thickness={1}
      color="#ffffff"
      trailColor="#8a8a8c"
      duration={6}
      trailLength={0.35}
      glow={0.45}
      backgroundColor="#0c0d10"
      textColor="#ffffff"
      borderColor="rgba(255, 255, 255, 0.1)"
    >
      <span className="announce-inner" dangerouslySetInnerHTML={{__html: inner}} />
    </StarBorder>,
  );
}

/* ---------------- SpotlightCard ---------------- */

const SPOT_TARGETS = '.tile:not(.step), .product-card, .cap-item, .viewer-panel';

async function mountSpotlights() {
  if (!finePointer || reduceMotion) return;
  const targets = Array.from(document.querySelectorAll<HTMLElement>(SPOT_TARGETS)).filter(
    (el) => !el.querySelector(':scope > .rb-spot'),
  );
  if (!targets.length) return;
  const {default: SpotlightCard} = await import('./reactbits/SpotlightCard.tsx');

  const slots = targets.map((el) => {
    const slot = document.createElement('span');
    slot.className = 'rb-spot';
    slot.setAttribute('aria-hidden', 'true');
    el.prepend(slot);
    el.classList.add('has-spot');
    return slot;
  });

  const quiet = {
    '--spotlight-card-surface': 'transparent',
    '--spotlight-card-shadow': 'none',
    '--spotlight-card-border': 'transparent',
  } as CSSProperties;

  const portalRoot = document.createElement('div');
  portalRoot.hidden = true;
  document.body.appendChild(portalRoot);
  createRoot(portalRoot).render(
    <>
      {slots.map((slot, i) =>
        createPortal(
          <SpotlightCard
            spotlightColor="#ffffff"
            intensity={0.07}
            spotlightSize={340}
            softness={0.85}
            borderGlow={0.55}
            proximity={40}
            flare={false}
            style={quiet}
          />,
          slot,
          `spot-${i}`,
        ),
      )}
    </>,
  );
}

/* ---------------- Dock ---------------- */

const DEMO_ICONS: Record<string, string> = {
  personal: 'fa-user',
  business: 'fa-store',
  menu: 'fa-utensils',
};

const DOCK_TOKENS = {
  '--dock-panel': 'rgba(16, 17, 19, 0.82)',
  '--dock-panel-edge': 'rgba(255, 255, 255, 0.08)',
  '--dock-panel-highlight': 'rgba(255, 255, 255, 0.1)',
  '--dock-tile': 'linear-gradient(180deg, #2a2b2f 0%, #18191c 100%)',
  '--dock-tile-edge': 'rgba(255, 255, 255, 0.08)',
  '--dock-tile-highlight': 'rgba(255, 255, 255, 0.14)',
  '--dock-label': '#1b1c1f',
  '--dock-dot': 'rgba(255, 255, 255, 0.85)',
} as CSSProperties;

function DemoDock({showcase, Dock}: {showcase: HTMLElement; Dock: typeof import('./reactbits/Dock.tsx').default}) {
  const tabs = Array.from(showcase.querySelectorAll<HTMLButtonElement>('[data-demo]'));
  const replay = showcase.querySelector<HTMLButtonElement>('[data-action="replay-demo-tap"]');
  const current = () => tabs.find((t) => t.classList.contains('is-active'))?.dataset.demo ?? 'personal';
  const [active, setActive] = useState(current);

  // main.js owns the demo state; follow the tabs if anything else changes them.
  useEffect(() => {
    const observer = new MutationObserver(() => setActive(current()));
    tabs.forEach((t) => observer.observe(t, {attributes: true, attributeFilter: ['class']}));
    return () => observer.disconnect();
  }, []);

  const items = tabs.map((tab) => {
    const key = tab.dataset.demo || 'personal';
    return {
      icon: <i className={`fa-solid ${DEMO_ICONS[key] ?? 'fa-circle'}`} aria-hidden="true" />,
      label: (tab.textContent || key).trim(),
      active: active === key,
      onClick: () => {
        tab.click();
        setActive(key);
      },
    };
  });
  if (replay) {
    items.push({separator: true} as never);
    items.push({
      icon: <i className="fa-solid fa-rotate-right" aria-hidden="true" />,
      label: 'Replay NFC tap',
      active: false,
      onClick: () => replay.click(),
    });
  }

  return (
    <Dock
      items={items}
      baseItemSize={42}
      magnification={58}
      distance={150}
      panelHeight={58}
      gap={8}
      roundness={0.55}
      accentColor="#ffffff"
      style={DOCK_TOKENS}
    />
  );
}

async function mountDocks() {
  const hosts = Array.from(document.querySelectorAll<HTMLElement>('[data-rb-dock]'));
  if (!hosts.length) return;
  const {default: Dock} = await import('./reactbits/Dock.tsx');
  hosts.forEach((host) => {
    const showcase = host.closest<HTMLElement>('.solutions-showcase');
    if (!showcase || !showcase.querySelector('[data-demo]') || !claim(host)) return;
    showcase.classList.add('has-dock');
    createRoot(host).render(<DemoDock showcase={showcase} Dock={Dock} />);
  });
}

/* ---------------- boot ---------------- */

function boot() {
  // index.html also serves customer cards and the portal; leave those alone.
  const landing = document.getElementById('landing-root');
  if (!landing || landing.hidden) return;
  mountField();
  enhanceTiles();
  void mountAnnounce();
  void mountDocks();
  void mountSpotlights();
}

boot();
