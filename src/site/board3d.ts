/**
 * Wires up the 3D counter-board viewers on the marketing pages.
 *
 * - `[data-board3d]` blocks get an inline viewer once they come near the
 *   viewport (three.js is only downloaded then).
 * - `[data-view-3d="<design>-<colour>"]` buttons open a full-screen viewer.
 *
 * Without WebGL the photo poster inside each stage simply stays put.
 */
import type {ColourId, DesignId} from './board-textures.ts';
import type {BoardViewer} from './board-viewer.ts';

const DESIGNS: Record<DesignId, {label: string; price: number; note: string}> = {
  custom: {
    label: 'Custom Branded NFC Board',
    price: 7499,
    note: 'Your logo and name printed edge to edge, a QR backup, and your live business page behind every tap.',
  },
  review: {
    label: 'Google Review NFC Board',
    price: 4999,
    note: 'One tap opens your Google review form. Includes your live business page for the menu and hours.',
  },
};

const COLOURS: Record<ColourId, {label: string}> = {
  black: {label: 'Matte Black'},
  white: {label: 'Crisp White'},
};

/** Matches the product cards and the order dialog in main.js. */
function orderFor(design: DesignId, colour: ColourId) {
  if (design === 'custom') {
    return {id: 'custom-nfc-board', name: `Custom Branded NFC Board (${COLOURS[colour].label})`, price: DESIGNS.custom.price};
  }
  const tone = colour === 'black' ? 'Black' : 'White';
  return {id: `google-review-board-${colour}`, name: `${tone} Google Review NFC Board`, price: DESIGNS.review.price};
}

const isDesign = (v: string | null | undefined): v is DesignId => !!v && v in DESIGNS;
const isColour = (v: string | null | undefined): v is ColourId => !!v && v in COLOURS;

const lkr = (n: number) => 'LKR ' + n.toLocaleString('en-US');

const handleFrom = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24) || 'yourbrand';

let webgl: boolean | null = null;
function hasWebGL() {
  if (webgl === null) {
    try {
      webgl = !!document.createElement('canvas').getContext('webgl2');
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

let viewerModule: Promise<typeof import('./board-viewer.ts')> | null = null;
const loadViewer = () => (viewerModule ??= import('./board-viewer.ts'));

/* ---------- shared control wiring ---------- */

interface Controls {
  root: HTMLElement;
  getViewer: () => BoardViewer | null;
  design: DesignId;
  colour: ColourId;
}

function syncUi(c: Controls) {
  const {root, design, colour} = c;
  const mark = (attr: string, value: string) =>
    root.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((b) => {
      const on = b.getAttribute(attr) === value;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', String(on));
    });
  mark('data-design', design);
  mark('data-colour', colour);

  const d = DESIGNS[design];
  const order = orderFor(design, colour);
  root.querySelectorAll<HTMLElement>('[data-board-label]').forEach((el) => (el.textContent = d.label));
  root.querySelectorAll<HTMLElement>('[data-board-colour]').forEach((el) => (el.textContent = COLOURS[colour].label));
  root.querySelectorAll<HTMLElement>('[data-board-price]').forEach((el) => (el.textContent = lkr(d.price)));
  root.querySelectorAll<HTMLElement>('[data-board-note]').forEach((el) => (el.textContent = d.note));
  root.querySelectorAll<HTMLElement>('[data-board-order]').forEach((el) => {
    el.dataset.orderId = order.id;
    el.dataset.orderName = order.name;
    el.dataset.orderPrice = String(order.price);
  });
  // The second line only exists on the custom print.
  root.querySelectorAll<HTMLElement>('[data-title-field]').forEach((el) => (el.hidden = design !== 'custom'));
}

function currentText(root: HTMLElement) {
  const name = root.querySelector<HTMLInputElement>('[data-viewer-name]')?.value || '';
  const title = root.querySelector<HTMLInputElement>('[data-viewer-title]')?.value || '';
  return {name, title, handle: handleFrom(name)};
}

function bindControls(c: Controls) {
  const {root} = c;
  syncUi(c);

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const d = t.closest<HTMLElement>('button[data-design]');
    const col = t.closest<HTMLElement>('button[data-colour]');
    if (d || col) {
      if (d && isDesign(d.dataset.design)) c.design = d.dataset.design;
      if (col && isColour(col.dataset.colour)) c.colour = col.dataset.colour;
      syncUi(c);
      c.getViewer()?.setVariant(c.design, c.colour);
      return;
    }
    const act = t.closest<HTMLElement>('[data-viewer-action]');
    if (!act) return;
    const v = c.getViewer();
    switch (act.dataset.viewerAction) {
      case 'flip':
        v?.flip();
        break;
      case 'zoom-in':
        v?.zoom(0.8);
        break;
      case 'zoom-out':
        v?.zoom(1.25);
        break;
      case 'reset':
        v?.resetView();
        break;
      case 'expand':
        openDialog(c.design, c.colour, currentText(root));
        break;
    }
  });

  // Arrow keys move within each radiogroup.
  root.querySelectorAll<HTMLElement>('[role="radiogroup"]').forEach((group) => {
    group.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const btns = [...group.querySelectorAll<HTMLElement>('[role="radio"]')];
      const i = btns.findIndex((b) => b.classList.contains('is-active'));
      const next = btns[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + btns.length) % btns.length];
      e.preventDefault();
      next.focus();
      next.click();
    });
  });

  const onText = () => c.getViewer()?.setText(currentText(root));
  root.querySelector('[data-viewer-name]')?.addEventListener('input', onText);
  root.querySelector('[data-viewer-title]')?.addEventListener('input', onText);
}

/** Creates the viewer inside `stage` and keeps it paused while off-screen. */
async function mountViewer(stage: HTMLElement, c: Controls, inline: boolean) {
  const {BoardViewer} = await loadViewer();
  const hint = stage.querySelector<HTMLElement>('.viewer-hint');
  const viewer = new BoardViewer(stage, {
    design: c.design,
    colour: c.colour,
    text: currentText(c.root),
    inline,
    onFirstInteraction: () => hint?.classList.add('is-hidden'),
  });
  stage.addEventListener('viewer-ready', () => stage.classList.add('is-ready'), {once: true});
  const io = new IntersectionObserver(([entry]) => viewer.setVisible(entry.isIntersecting), {threshold: 0.01});
  io.observe(stage);
  return {
    viewer,
    destroy() {
      io.disconnect();
      viewer.dispose();
    },
  };
}

/* ---------- inline viewers ---------- */

function initInline(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('[data-viewer-stage]');
  if (!stage) return;
  let viewer: BoardViewer | null = null;
  const ctl: Controls = {
    root,
    getViewer: () => viewer,
    design: isDesign(root.dataset.defaultDesign) ? root.dataset.defaultDesign : 'custom',
    colour: isColour(root.dataset.defaultColour) ? root.dataset.defaultColour : 'black',
  };
  bindControls(ctl);
  if (!hasWebGL()) {
    root.classList.add('no-webgl');
    return;
  }
  const start = new IntersectionObserver(
    async ([entry]) => {
      if (!entry.isIntersecting) return;
      start.disconnect();
      try {
        ({viewer} = await mountViewer(stage, ctl, true));
      } catch (err) {
        console.warn('[board3d] viewer failed to start', err);
        root.classList.add('no-webgl');
      }
    },
    {rootMargin: '300px 0px'},
  );
  start.observe(stage);
}

/* ---------- full-screen dialog ---------- */

let dialogOpen = false;

const chip = (attr: string, value: string, label: string, swatch: string) =>
  `<button type="button" class="viewer-chip" role="radio" aria-checked="false" ${attr}="${value}"><span class="viewer-swatch is-${swatch}" aria-hidden="true"></span>${label}</button>`;

function toolButtons() {
  const b = (action: string, label: string, icon: string) =>
    `<button type="button" class="viewer-tool" data-viewer-action="${action}" aria-label="${label}" title="${label}"><i class="fa-solid ${icon}" aria-hidden="true"></i></button>`;
  return (
    b('flip', 'Turn the board around', 'fa-rotate') +
    b('zoom-in', 'Zoom in', 'fa-plus') +
    b('zoom-out', 'Zoom out', 'fa-minus') +
    b('reset', 'Reset view', 'fa-arrows-to-circle')
  );
}

function openDialog(design: DesignId, colour: ColourId, text: ReturnType<typeof currentText>) {
  if (dialogOpen) return;
  if (!hasWebGL()) {
    document.querySelector('[data-board3d]')?.scrollIntoView({behavior: 'smooth'});
    return;
  }
  dialogOpen = true;
  const opener = document.activeElement as HTMLElement | null;
  const wrap = document.createElement('div');
  wrap.className = 'viewer-dialog';
  wrap.innerHTML = `
    <div class="viewer-dialog-card" role="dialog" aria-modal="true" aria-labelledby="viewer-dialog-title">
      <div class="viewer-dialog-head">
        <div>
          <div class="viewer-dialog-kicker">3D view · drag to turn</div>
          <h2 id="viewer-dialog-title"><span data-board-label></span> · <span data-board-colour></span></h2>
        </div>
        <button type="button" class="modal-close-btn" data-close aria-label="Close 3D view">✕</button>
      </div>
      <div class="viewer-stage viewer-stage-dialog" data-viewer-stage>
        <span class="viewer-hint">Drag to turn · scroll or pinch to zoom · double-click to turn round</span>
      </div>
      <div class="viewer-bar">
        <div class="viewer-chips" role="radiogroup" aria-label="Board design">
          ${chip('data-design', 'custom', 'Custom branded', 'custom')}${chip('data-design', 'review', 'Google review', 'review')}
        </div>
        <div class="viewer-chips" role="radiogroup" aria-label="Board colour">
          ${chip('data-colour', 'black', 'Matte Black', 'black')}${chip('data-colour', 'white', 'Crisp White', 'white')}
        </div>
        <div class="viewer-tools">${toolButtons()}</div>
      </div>
      <div class="viewer-dialog-foot">
        <p><b data-board-price></b> · one-time · <span data-board-note></span></p>
        <button type="button" class="cta" data-board-order data-close>Order this board</button>
      </div>
      <input type="hidden" data-viewer-name value="${text.name.replace(/"/g, '&quot;')}" />
      <input type="hidden" data-viewer-title value="${text.title.replace(/"/g, '&quot;')}" />
    </div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('modal-open');

  const stage = wrap.querySelector<HTMLElement>('[data-viewer-stage]')!;
  let mounted: Awaited<ReturnType<typeof mountViewer>> | null = null;
  const ctl: Controls = {root: wrap, getViewer: () => mounted?.viewer ?? null, design, colour};
  bindControls(ctl);
  mountViewer(stage, ctl, false).then((m) => {
    if (dialogOpen) mounted = m;
    else m.destroy();
  });

  const close = () => {
    dialogOpen = false;
    mounted?.destroy();
    wrap.remove();
    document.body.classList.remove('modal-open');
    document.removeEventListener('keydown', onKey);
    opener?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') {
      const f = [...wrap.querySelectorAll<HTMLElement>('button, a[href]')];
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener('keydown', onKey);
  // The order button keeps its own click (main.js opens the order dialog),
  // then the 3D view closes underneath it.
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === wrap || t.closest('[data-close]')) close();
  });
  wrap.querySelector<HTMLElement>('.modal-close-btn')?.focus();
}

/* ---------- boot ---------- */

function boot() {
  document.querySelectorAll<HTMLElement>('[data-board3d]').forEach(initInline);
  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-view-3d]');
    if (!btn) return;
    e.preventDefault();
    const [d, c] = (btn.getAttribute('data-view-3d') || '').split('-');
    let colour: ColourId = isColour(c) ? c : 'black';
    // The custom board card has its own colour swatches; follow them.
    const picked = btn.closest('.product-card')?.querySelector<HTMLElement>('.prod-swatch.is-active');
    if (picked?.dataset.boardColor) colour = /white/i.test(picked.dataset.boardColor) ? 'white' : 'black';
    openDialog(isDesign(d) ? d : 'custom', colour, {name: '', title: '', handle: 'yourbrand'});
  });
  // Product visuals act as buttons: open on Enter / Space too.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = (e.target as HTMLElement).closest?.<HTMLElement>('[data-view-3d][role="button"]');
    if (!el) return;
    e.preventDefault();
    el.click();
  });
  // Warm the three.js chunk when someone hovers a "View in 3D" button.
  document.addEventListener(
    'pointerover',
    (e) => {
      if ((e.target as HTMLElement).closest?.('[data-view-3d]') && hasWebGL()) loadViewer();
    },
    {passive: true},
  );
  document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = String(new Date().getFullYear())));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
