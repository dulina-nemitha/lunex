/**
 * Wires up the 3D card viewers on the marketing pages.
 *
 * - `[data-card3d]` blocks get an inline viewer once they come near the
 *   viewport (three.js is only downloaded then).
 * - `[data-view-3d="<finish>"]` buttons open a full-screen viewer dialog.
 *
 * Without WebGL the static poster inside each stage simply stays put.
 */
import type {FinishId} from './card-textures.ts';
import type {CardViewer} from './card-viewer.ts';

const FINISHES: Record<FinishId, {label: string; price: string; note: string; notify: string}> = {
  pvc: {
    label: 'Matte Black PVC',
    price: 'LKR 5,700',
    note: 'Matte laminate, UV-printed white ink, spot-gloss detail and a printed QR backup.',
    notify: 'Matte Black PVC Card',
  },
  walnut: {
    label: 'Walnut & Bamboo',
    price: 'LKR 8,700',
    note: 'Natural timber with precision laser engraving. Every grain pattern is one of a kind.',
    notify: 'Natural Walnut & Bamboo Card',
  },
  titanium: {
    label: 'Brushed Titanium',
    price: 'LKR 14,700',
    note: 'Heavyweight brushed metal, dual-side laser engraving and an anti-interference NFC core.',
    notify: 'Brushed Titanium Metal Card',
  },
};

const isFinish = (v: string | null | undefined): v is FinishId => !!v && v in FINISHES;

const notifyUrl = (finish: FinishId) =>
  'https://wa.me/94729999245?text=' +
  encodeURIComponent(`Hi Lunex NFC, please let me know when the ${FINISHES[finish].notify} is back in stock.`);

const handleFrom = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24) || 'yourname';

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

let viewerModule: Promise<typeof import('./card-viewer.ts')> | null = null;
const loadViewer = () => (viewerModule ??= import('./card-viewer.ts'));

/* ---------- shared control wiring ---------- */

interface Controls {
  root: HTMLElement;
  stage: HTMLElement;
  getViewer: () => CardViewer | null;
  finish: FinishId;
}

function syncFinishUi(root: HTMLElement, finish: FinishId) {
  root.querySelectorAll<HTMLElement>('[data-finish]').forEach((b) => {
    const on = b.dataset.finish === finish;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', String(on));
  });
  root.querySelectorAll<HTMLElement>('[data-finish-label]').forEach((el) => (el.textContent = FINISHES[finish].label));
  root.querySelectorAll<HTMLElement>('[data-finish-price]').forEach((el) => (el.textContent = FINISHES[finish].price));
  root.querySelectorAll<HTMLElement>('[data-finish-note]').forEach((el) => (el.textContent = FINISHES[finish].note));
  root.querySelectorAll<HTMLAnchorElement>('a[data-finish-notify]').forEach((a) => (a.href = notifyUrl(finish)));
}

function bindControls(c: Controls) {
  const {root} = c;
  syncFinishUi(root, c.finish);

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const fin = t.closest<HTMLElement>('button[data-finish]');
    if (fin && isFinish(fin.dataset.finish)) {
      c.finish = fin.dataset.finish;
      syncFinishUi(root, c.finish);
      c.getViewer()?.setFinish(c.finish);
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
        openDialog(c.finish, currentText(root));
        break;
    }
  });

  // Arrow keys on the radiogroup move between finishes.
  root.querySelectorAll<HTMLElement>('[role="radiogroup"]').forEach((group) => {
    group.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const btns = [...group.querySelectorAll<HTMLElement>('[data-finish]')];
      const i = btns.findIndex((b) => b.classList.contains('is-active'));
      const next = btns[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + btns.length) % btns.length];
      e.preventDefault();
      next.focus();
      next.click();
    });
  });

  const nameEl = root.querySelector<HTMLInputElement>('[data-viewer-name]');
  const titleEl = root.querySelector<HTMLInputElement>('[data-viewer-title]');
  const onText = () => c.getViewer()?.setText(currentText(root));
  nameEl?.addEventListener('input', onText);
  titleEl?.addEventListener('input', onText);
}

function currentText(root: HTMLElement) {
  const name = root.querySelector<HTMLInputElement>('[data-viewer-name]')?.value || '';
  const title = root.querySelector<HTMLInputElement>('[data-viewer-title]')?.value || '';
  return {name, title, handle: handleFrom(name)};
}

/** Creates the viewer inside `stage` and keeps it paused while off-screen. */
async function mountViewer(stage: HTMLElement, finish: FinishId, text: ReturnType<typeof currentText>, inline: boolean) {
  const {CardViewer} = await loadViewer();
  const hint = stage.querySelector<HTMLElement>('.viewer-hint');
  const viewer = new CardViewer(stage, {
    finish,
    text,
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
  let viewer: CardViewer | null = null;
  const ctl: Controls = {
    root,
    stage,
    getViewer: () => viewer,
    finish: isFinish(root.dataset.defaultFinish) ? root.dataset.defaultFinish : 'pvc',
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
        ({viewer} = await mountViewer(stage, ctl.finish, currentText(root), true));
      } catch (err) {
        console.warn('[card3d] viewer failed to start', err);
        root.classList.add('no-webgl');
      }
    },
    {rootMargin: '300px 0px'},
  );
  start.observe(stage);
}

/* ---------- full-screen dialog ---------- */

let dialogOpen = false;

function finishButtons() {
  return (Object.keys(FINISHES) as FinishId[])
    .map(
      (f) =>
        `<button type="button" class="viewer-chip" role="radio" aria-checked="false" data-finish="${f}"><span class="viewer-swatch is-${f}" aria-hidden="true"></span>${FINISHES[f].label}</button>`,
    )
    .join('');
}

function toolButtons(withExpand: boolean) {
  const b = (action: string, label: string, icon: string) =>
    `<button type="button" class="viewer-tool" data-viewer-action="${action}" aria-label="${label}" title="${label}"><i class="fa-solid ${icon}" aria-hidden="true"></i></button>`;
  return (
    b('flip', 'Flip card', 'fa-rotate') +
    b('zoom-in', 'Zoom in', 'fa-plus') +
    b('zoom-out', 'Zoom out', 'fa-minus') +
    b('reset', 'Reset view', 'fa-arrows-to-circle') +
    (withExpand ? b('expand', 'Full screen', 'fa-expand') : '')
  );
}

function openDialog(finish: FinishId, text: ReturnType<typeof currentText>) {
  if (dialogOpen) return;
  if (!hasWebGL()) {
    document.querySelector('#viewer')?.scrollIntoView({behavior: 'smooth'});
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
          <h2 id="viewer-dialog-title" data-finish-label></h2>
        </div>
        <button type="button" class="modal-close-btn" data-close aria-label="Close 3D view">✕</button>
      </div>
      <div class="viewer-stage viewer-stage-dialog" data-viewer-stage>
        <span class="viewer-hint">Drag to turn · scroll or pinch to zoom · double-click to flip</span>
      </div>
      <div class="viewer-bar">
        <div class="viewer-chips" role="radiogroup" aria-label="Card finish">${finishButtons()}</div>
        <div class="viewer-tools">${toolButtons(false)}</div>
      </div>
      <div class="viewer-dialog-foot">
        <p><b data-finish-price></b> · one-time · <span data-finish-note></span></p>
        <a class="cta" data-finish-notify target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i>&nbsp; Notify me when it's back</a>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('modal-open');

  const stage = wrap.querySelector<HTMLElement>('[data-viewer-stage]')!;
  let mounted: Awaited<ReturnType<typeof mountViewer>> | null = null;
  const ctl: Controls = {root: wrap, stage, getViewer: () => mounted?.viewer ?? null, finish};
  bindControls(ctl);
  mountViewer(stage, finish, text, false).then((m) => {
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
      // keep focus inside the dialog
      const f = [...wrap.querySelectorAll<HTMLElement>('button, a[href], input')];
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
  wrap.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === wrap || t.closest('[data-close]')) close();
  });
  wrap.querySelector<HTMLElement>('[data-close]')?.focus();
}

/* ---------- boot ---------- */

function boot() {
  document.querySelectorAll<HTMLElement>('[data-card3d]').forEach(initInline);
  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-view-3d]');
    if (!btn) return;
    e.preventDefault();
    const f = btn.dataset.view3d;
    openDialog(isFinish(f) ? f : 'pvc', {name: '', title: '', handle: 'yourname'});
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

export {toolButtons, finishButtons};
