/**
 * Interactive, physically based 3D view of a Lunex NFC card.
 *
 * Real ISO ID-1 dimensions, a bevelled edge that catches highlights, and
 * finish-specific materials: matte PVC with spot-UV gloss, oiled walnut with
 * laser-burnt engraving, and brushed titanium with anisotropic reflections
 * and an annealed-black engraving. Lit by an HDR studio environment.
 */
import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NoColorSpace,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  Shape,
  SRGBColorSpace,
  Timer,
  Vector2,
  WebGLRenderer,
} from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CARD_MM, drawBack, drawFront, EDGE, THICKNESS, type CardText, type FinishId} from './card-textures.ts';

/** Scene units: 1 unit = 10 mm. */
const U = 0.1;
const CW = CARD_MM.w * U;
const CH = CARD_MM.h * U;
const CR = CARD_MM.r * U;

export interface ViewerOptions {
  finish: FinishId;
  text: CardText;
  /** Inline viewers let the page scroll over them; the dialog viewer captures the wheel. */
  inline: boolean;
  onFirstInteraction?: () => void;
}

function cardGeometry(thicknessMm: number) {
  const t = thicknessMm * U;
  const bevel = Math.min(0.018, t * 0.24);
  const depth = t - bevel * 2;
  // ExtrudeGeometry grows the outline by `bevel`, so draw it inset by that much.
  const w = CW - bevel * 2;
  const h = CH - bevel * 2;
  const r = CR - bevel;
  const shape = new Shape();
  const x0 = -w / 2;
  const y0 = -h / 2;
  shape.moveTo(x0 + r, y0);
  shape.lineTo(x0 + w - r, y0);
  shape.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x0 + w, y0 + h - r);
  shape.absarc(x0 + w - r, y0 + h - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x0 + r, y0 + h);
  shape.absarc(x0 + r, y0 + h - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, y0 + r);
  shape.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);

  // Faces map 0–1 across the full card; the back is mirrored so its print
  // reads correctly once the card is turned over.
  const uvGenerator = {
    generateTopUV(_g: unknown, v: number[], a: number, b: number, c: number) {
      return [a, b, c].map((i) => {
        const x = (v[i * 3] + CW / 2) / CW;
        const y = (v[i * 3 + 1] + CH / 2) / CH;
        return new Vector2(v[i * 3 + 2] < depth / 2 ? 1 - x : x, y);
      });
    },
    generateSideWallUV(_g: unknown, v: number[], a: number, b: number, c: number, d: number) {
      return [a, b, c, d].map((i) => new Vector2((v[i * 3] + v[i * 3 + 1]) / CW, v[i * 3 + 2] / t));
    },
  };

  const geo = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 28,
    UVGenerator: uvGenerator as never,
  });
  geo.translate(0, 0, -depth / 2);

  // ExtrudeGeometry puts both lids in group 0 (back lid first, then front) and
  // the walls in group 1. Split the lids so front and back get their own print.
  const [lids, walls] = geo.groups;
  const half = lids.count / 2;
  const pos = geo.getAttribute('position');
  const firstIsBack = pos.getZ(lids.start) < 0;
  geo.clearGroups();
  geo.addGroup(lids.start, half, firstIsBack ? 1 : 0);
  geo.addGroup(lids.start + half, half, firstIsBack ? 0 : 1);
  geo.addGroup(walls.start, walls.count, 2);
  return geo;
}

/** A soft elliptical contact shadow, drawn once. */
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

export class CardViewer {
  readonly canvas: HTMLCanvasElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera: PerspectiveCamera;
  private controls: OrbitControls;
  private card = new Group();
  private mesh: Mesh | null = null;
  private shadow: Mesh;
  private timer = new Timer();
  private finish: FinishId;
  private text: CardText;
  private texWidth: number;
  private maxAniso: number;
  private flipTarget = 0;
  private flipAngle = 0;
  /** Camera distance that frames the whole card for the current stage size. */
  private homeDistance = 19;
  private intro = 1;
  private running = false;
  private visible = true;
  private interacted = false;
  private idleSince = 0;
  private buildToken = 0;
  private resizeObs: ResizeObserver;
  private disposers: Array<() => void> = [];
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private opts: ViewerOptions;

  constructor(private host: HTMLElement, opts: ViewerOptions) {
    this.opts = opts;
    this.finish = opts.finish;
    this.text = {...opts.text};
    this.texWidth = Math.min(window.innerWidth, window.innerHeight) < 600 ? 1280 : 2048;

    this.renderer = new WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x000000, 0);
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'viewer-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.canvas);

    // Studio lighting: a neutral room for reflections plus one soft key light
    // so the bevel and the engraving pick up a clear highlight.
    const pmrem = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.035).texture;
    this.scene.environmentIntensity = 0.95;
    room.dispose();
    pmrem.dispose();
    const key = new DirectionalLight(0xffffff, 1.6);
    key.position.set(-4, 6, 8);
    this.scene.add(key);
    const rim = new DirectionalLight(new Color('#dfe6ff'), 0.6);
    rim.position.set(6, -2, -6);
    this.scene.add(rim);

    this.camera = new PerspectiveCamera(28, 1, 0.1, 100);
    this.camera.position.set(0, 0.6, 19);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.7;
    this.controls.zoomSpeed = 0.6;
    this.controls.minPolarAngle = MathUtils.degToRad(18);
    this.controls.maxPolarAngle = MathUtils.degToRad(162);
    this.controls.autoRotate = !this.reduced;
    this.controls.autoRotateSpeed = 1.4;
    this.controls.addEventListener('start', () => this.onInteract());
    this.controls.addEventListener('end', () => (this.idleSince = performance.now()));

    if (opts.inline) {
      // Let the page keep scrolling: vertical swipes and plain wheel scrolls
      // pass through; horizontal drags rotate, ctrl/⌘ + wheel zooms.
      this.canvas.style.touchAction = 'pan-y';
      const onWheel = (e: WheelEvent) => {
        if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
      };
      host.addEventListener('wheel', onWheel, {capture: true});
      this.disposers.push(() => host.removeEventListener('wheel', onWheel, {capture: true}));
    }
    const onDbl = () => this.flip();
    this.canvas.addEventListener('dblclick', onDbl);
    this.disposers.push(() => this.canvas.removeEventListener('dblclick', onDbl));

    this.shadow = new Mesh(
      new PlaneGeometry(CW * 1.25, CW * 0.42),
      new MeshBasicMaterial({map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.85}),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = -CH / 2 - 1.1;
    this.scene.add(this.shadow);
    this.scene.add(this.card);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();

    const onVis = () => this.setVisible(!document.hidden && this.visible);
    document.addEventListener('visibilitychange', onVis);
    this.disposers.push(() => document.removeEventListener('visibilitychange', onVis));

    this.timer.connect(document);
    this.build();
  }

  /* ---------- public controls ---------- */

  setFinish(finish: FinishId) {
    if (finish === this.finish) return;
    this.finish = finish;
    this.build();
  }

  private textTimer = 0;
  setText(text: Partial<CardText>) {
    this.text = {...this.text, ...text};
    window.clearTimeout(this.textTimer);
    this.textTimer = window.setTimeout(() => this.build(), 160);
  }

  flip() {
    this.onInteract();
    this.flipTarget += Math.PI;
  }

  /** Puts the camera back in front of the card, at the default distance. */
  resetView() {
    this.onInteract();
    this.flipTarget = Math.round(this.flipTarget / (Math.PI * 2)) * Math.PI * 2;
    this.camera.position.set(0, 0.6, this.homeDistance);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  /** factor < 1 zooms in. */
  zoom(factor: number) {
    this.onInteract();
    const dir = this.camera.position.clone().sub(this.controls.target);
    const len = MathUtils.clamp(dir.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(dir.setLength(len));
  }

  setVisible(v: boolean) {
    this.visible = v;
    const run = v && !document.hidden;
    if (run && !this.running) {
      this.running = true;
      this.timer.reset();
      this.renderer.setAnimationLoop(() => this.tick());
    } else if (!run && this.running) {
      this.running = false;
      this.renderer.setAnimationLoop(null);
    }
  }

  /** A PNG of the current view, used for share images. */
  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }

  dispose() {
    this.setVisible(false);
    window.clearTimeout(this.textTimer);
    this.resizeObs.disconnect();
    this.disposers.forEach((d) => d());
    this.controls.dispose();
    this.disposeCard();
    this.scene.environment?.dispose();
    (this.shadow.material as MeshBasicMaterial).map?.dispose();
    (this.shadow.material as MeshBasicMaterial).dispose();
    this.shadow.geometry.dispose();
    this.timer.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  /* ---------- internals ---------- */

  private onInteract() {
    this.controls.autoRotate = false;
    this.idleSince = performance.now();
    if (!this.interacted) {
      this.interacted = true;
      this.opts.onFirstInteraction?.();
    }
  }

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = 28;
    this.camera.updateProjectionMatrix();
    // Frame the card so it fills ~72% of the width (or ~60% of the height on
    // wide stages), whichever is tighter.
    const vHalf = MathUtils.degToRad(this.camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * this.camera.aspect);
    const byWidth = CW / 0.72 / 2 / Math.tan(hHalf);
    const byHeight = CH / 0.6 / 2 / Math.tan(vHalf);
    const prev = this.homeDistance;
    this.homeDistance = Math.max(byWidth, byHeight);
    this.controls.maxDistance = this.homeDistance * 1.5;
    this.controls.minDistance = this.homeDistance * 0.4;
    // Follow the new framing unless the visitor has zoomed on purpose.
    const cur = this.camera.position.distanceTo(this.controls.target);
    if (Math.abs(cur - prev) < 0.01 || !this.interacted) {
      this.camera.position.setLength(this.homeDistance);
    }
  }

  private tex(canvas: HTMLCanvasElement, color: boolean) {
    const t = new CanvasTexture(canvas);
    t.colorSpace = color ? SRGBColorSpace : NoColorSpace;
    t.anisotropy = this.maxAniso;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.generateMipmaps = true;
    return t;
  }

  private async build() {
    const token = ++this.buildToken;
    const finish = this.finish;
    const [front, back] = await Promise.all([
      drawFront(finish, this.text, this.texWidth),
      drawBack(finish, this.text, this.texWidth),
    ]);
    if (token !== this.buildToken) return; // a newer build started meanwhile

    const face = (side: typeof front) => {
      const data = this.tex(side.data, false);
      const m = new MeshPhysicalMaterial({
        map: this.tex(side.color, true),
        roughnessMap: data,
        metalnessMap: data,
        bumpMap: data,
        roughness: 1,
        metalness: 1,
        bumpScale: finish === 'walnut' ? 2.2 : finish === 'titanium' ? 1.2 : 0.6,
      });
      if (finish === 'titanium') {
        // brushed along the long side
        m.anisotropy = 0.75;
        m.anisotropyRotation = 0;
      }
      if (finish === 'walnut') {
        // hard-wax oil: a faint, soft sheen over the grain
        m.clearcoat = 0.12;
        m.clearcoatRoughness = 0.6;
      }
      return m;
    };
    const edge = EDGE[finish];
    const edgeMat = new MeshPhysicalMaterial({
      color: new Color(edge.color),
      roughness: edge.roughness,
      metalness: edge.metalness,
    });
    if (finish === 'walnut') {
      // end grain on the edge, using the face's wood
      edgeMat.map = this.tex(front.color, true);
      edgeMat.color = new Color('#c9a184');
    }

    const geometry = cardGeometry(THICKNESS[finish]);
    const mesh = new Mesh(geometry, [face(front), face(back), edgeMat]);
    this.disposeCard();
    this.mesh = mesh;
    this.card.add(mesh);
    if (!this.running && this.visible) this.setVisible(true);
    this.host.dispatchEvent(new CustomEvent('viewer-ready'));
  }

  private disposeCard() {
    if (!this.mesh) return;
    this.card.remove(this.mesh);
    this.mesh.geometry.dispose();
    const mats = this.mesh.material as MeshPhysicalMaterial[];
    const seen = new Set<unknown>();
    for (const m of mats) {
      for (const t of [m.map, m.roughnessMap, m.metalnessMap, m.bumpMap]) {
        if (t && !seen.has(t)) {
          seen.add(t);
          t.dispose();
        }
      }
      m.dispose();
    }
    this.mesh = null;
  }

  private tick() {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const t = this.timer.getElapsed();

    // Intro: the card swings in from edge-on.
    if (this.intro > 0) {
      this.intro = this.reduced ? 0 : Math.max(0, this.intro - dt * 0.9);
    }
    const introEase = 1 - Math.pow(1 - (1 - this.intro), 3);
    const introRot = (1 - introEase) * -1.35;

    // Flip toward the target with a critically damped ease.
    this.flipAngle += (this.flipTarget - this.flipAngle) * Math.min(1, dt * 7);
    this.card.rotation.y = this.flipAngle + introRot;

    // A slow float, like a product shot on a turntable.
    const bob = this.reduced ? 0 : Math.sin(t * 1.1) * 0.06;
    this.card.position.y = bob;
    const sm = this.shadow.material as MeshBasicMaterial;
    sm.opacity = 0.78 - bob * 1.6;
    // The shadow turns with the card (local x of the floor plane = card x).
    this.shadow.rotation.z = this.card.rotation.y;

    // Resume the turntable after a while without input.
    if (this.interacted && !this.controls.autoRotate && !this.reduced) {
      if (performance.now() - this.idleSince > 6000) this.controls.autoRotate = true;
    }

    this.controls.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
