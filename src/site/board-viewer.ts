/**
 * Interactive, physically based 3D view of a Lunex counter board: the
 * L-shaped acrylic stand that holds the NFC tag.
 *
 * One sheet, bent once: an upright panel that leans back a little, a rounded
 * bend, and a foot that runs underneath it. The printed front is generated in
 * board-textures.ts; the sheet itself is matte black or white acrylic with a
 * light clear coat. Lit by an HDR studio environment.
 */
import {
  ACESFilmicToneMapping,
  Box3,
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
  Vector3,
  WebGLRenderer,
} from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {isLight, onTheme} from './theme.ts';
import {BOARD_MM, BODY, drawBack, drawFront, type BoardText, type ColourId, type DesignId} from './board-textures.ts';

/** Scene units: 1 unit = 10 mm. */
const U = 0.1;
const PW = BOARD_MM.w * U;
const PH = BOARD_MM.h * U;
const PR = BOARD_MM.r * U;
const T = BOARD_MM.t * U;
const FOOT = BOARD_MM.foot * U;
/** Inner radius of the bend and how far the panel leans back from vertical. */
const BEND_R = 0.45;
const TILT = MathUtils.degToRad(13);
/** The camera looks a little below the board's centre so it sits clear of the toolbar. */
const AIM_Y = -0.9;

export interface ViewerOptions {
  design: DesignId;
  colour: ColourId;
  text: BoardText;
  /** Inline viewers let the page scroll over them; the dialog viewer captures the wheel. */
  inline: boolean;
  onFirstInteraction?: () => void;
}

/** The upright panel: rounded top corners, square bottom where it meets the bend. */
function panelGeometry() {
  const bevel = 0.012;
  const depth = T - bevel * 2;
  const w = PW - bevel * 2;
  const h = PH - bevel;
  const r = PR - bevel;
  const x0 = -w / 2;
  const shape = new Shape();
  shape.moveTo(x0, 0);
  shape.lineTo(x0 + w, 0);
  shape.lineTo(x0 + w, h - r);
  shape.absarc(x0 + w - r, h - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x0 + r, h);
  shape.absarc(x0 + r, h - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, 0);

  // Lids map 0–1 across the panel; the back is mirrored so it reads correctly
  // from behind.
  const uvGenerator = {
    generateTopUV(_g: unknown, v: number[], a: number, b: number, c: number) {
      return [a, b, c].map((i) => {
        const x = (v[i * 3] + PW / 2) / PW;
        const y = v[i * 3 + 1] / PH;
        return new Vector2(v[i * 3 + 2] < depth / 2 ? 1 - x : x, y);
      });
    },
    generateSideWallUV(_g: unknown, v: number[], a: number, b: number, c: number, d: number) {
      return [a, b, c, d].map((i) => new Vector2((v[i * 3] + v[i * 3 + 1]) / PW, v[i * 3 + 2] / T));
    },
  };

  const geo = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 20,
    UVGenerator: uvGenerator as never,
  });
  // Front face at z = 0, back face at z = -T.
  geo.translate(0, 0, -(depth + bevel));

  // Split the lids (group 0 holds both) so the front and back get their own print.
  const [lids, walls] = geo.groups;
  const half = lids.count / 2;
  const pos = geo.getAttribute('position');
  const firstIsBack = pos.getZ(lids.start) < -T / 2;
  geo.clearGroups();
  geo.addGroup(lids.start, half, firstIsBack ? 1 : 0);
  geo.addGroup(lids.start + half, half, firstIsBack ? 0 : 1);
  geo.addGroup(walls.start, walls.count, 2);
  return geo;
}

/**
 * The bend and the foot, drawn as a side profile (x = depth, y = height) and
 * extruded across the board's width.
 */
function footGeometry() {
  const ri = BEND_R;
  const ro = BEND_R + T;
  const cy = T + ri;
  const shape = new Shape();
  shape.moveTo(-FOOT, 0);
  shape.lineTo(0, 0);
  shape.absarc(0, cy, ro, -Math.PI / 2, TILT, false);
  shape.lineTo(ri * Math.cos(TILT), cy + ri * Math.sin(TILT));
  shape.absarc(0, cy, ri, TILT, -Math.PI / 2, true);
  shape.lineTo(-FOOT, T);
  shape.lineTo(-FOOT, 0);
  const geo = new ExtrudeGeometry(shape, {
    depth: PW - 0.02,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 18,
  });
  // Profile x → scene z, extrusion → scene x, centred across the width.
  geo.rotateY(-Math.PI / 2);
  geo.translate(PW / 2 - 0.01, 0, 0);
  return geo;
}

/** Where the panel's front-bottom edge sits once it leaves the bend. */
function panelOrigin() {
  const ro = BEND_R + T;
  return {z: ro * Math.cos(TILT), y: T + BEND_R + ro * Math.sin(TILT)};
}

/** A soft elliptical contact shadow, drawn once. */
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.6)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

export class BoardViewer {
  readonly canvas: HTMLCanvasElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera: PerspectiveCamera;
  private controls: OrbitControls;
  /** Turns as a whole; `stand` inside it is offset so the board is centred. */
  private turntable = new Group();
  private stand = new Group();
  private meshes: Mesh[] = [];
  private shadow: Mesh;
  private timer = new Timer();
  private design: DesignId;
  private colour: ColourId;
  private text: BoardText;
  private texWidth: number;
  private maxAniso: number;
  private turnTarget = 0;
  private turnAngle = 0;
  private homeDistance = 30;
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
  private textTimer = 0;

  constructor(private host: HTMLElement, opts: ViewerOptions) {
    this.opts = opts;
    this.design = opts.design;
    this.colour = opts.colour;
    this.text = {...opts.text};
    this.texWidth = Math.min(window.innerWidth, window.innerHeight) < 600 ? 1280 : 2048;

    this.renderer = new WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x000000, 0);
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'viewer-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.canvas);

    // A neutral room for reflections, one soft key light and a cool violet rim
    // that picks out the edge of the sheet.
    const pmrem = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.035).texture;
    this.scene.environmentIntensity = 0.85;
    room.dispose();
    pmrem.dispose();
    const key = new DirectionalLight(0xffffff, 1.5);
    key.position.set(-5, 8, 9);
    this.scene.add(key);
    const rim = new DirectionalLight(new Color('#c9bcff'), 0.55);
    rim.position.set(7, 1.5, -8);
    this.scene.add(rim);

    this.camera = new PerspectiveCamera(26, 1, 0.1, 200);
    this.camera.position.set(0, 3, 30);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.set(0, AIM_Y, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.7;
    this.controls.zoomSpeed = 0.6;
    this.controls.minPolarAngle = MathUtils.degToRad(22);
    this.controls.maxPolarAngle = MathUtils.degToRad(94);
    this.controls.autoRotate = !this.reduced;
    this.controls.autoRotateSpeed = 1.2;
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
      new PlaneGeometry(PW * 1.7, FOOT * 2.6),
      new MeshBasicMaterial({map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.9}),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    const shade = () => ((this.shadow.material as MeshBasicMaterial).opacity = isLight() ? 0.4 : 0.9);
    shade();
    this.disposers.push(onTheme(shade));
    this.turntable.add(this.stand);
    this.scene.add(this.shadow);
    this.scene.add(this.turntable);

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

  setVariant(design: DesignId, colour: ColourId) {
    if (design === this.design && colour === this.colour) return;
    this.design = design;
    this.colour = colour;
    this.build();
  }

  setText(text: Partial<BoardText>) {
    this.text = {...this.text, ...text};
    window.clearTimeout(this.textTimer);
    this.textTimer = window.setTimeout(() => this.build(), 160);
  }

  /** Turns the board round to show the other side. */
  flip() {
    this.onInteract();
    this.turnTarget += Math.PI;
  }

  /** Puts the camera back in front of the board, at the default distance. */
  resetView() {
    this.onInteract();
    this.turnTarget = Math.round(this.turnTarget / (Math.PI * 2)) * Math.PI * 2;
    this.controls.target.set(0, AIM_Y, 0);
    this.camera.position.copy(this.homePosition());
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

  dispose() {
    this.setVisible(false);
    window.clearTimeout(this.textTimer);
    this.resizeObs.disconnect();
    this.disposers.forEach((d) => d());
    this.controls.dispose();
    this.disposeStand();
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

  /** Slightly above eye level, the way you'd see it on a counter. */
  private homePosition() {
    return new Vector3(0, Math.sin(MathUtils.degToRad(9)), Math.cos(MathUtils.degToRad(9)))
      .multiplyScalar(this.homeDistance)
      .add(this.controls.target);
  }

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Fit the whole stand: ~70% of the height, or ~58% of the width.
    const vHalf = MathUtils.degToRad(this.camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * this.camera.aspect);
    const standH = PH * Math.cos(TILT) + T + BEND_R;
    const byHeight = (standH + Math.abs(AIM_Y) * 2) / 0.78 / 2 / Math.tan(vHalf);
    const byWidth = PW / 0.58 / 2 / Math.tan(hHalf);
    const prev = this.homeDistance;
    this.homeDistance = Math.max(byWidth, byHeight);
    this.controls.maxDistance = this.homeDistance * 1.5;
    this.controls.minDistance = this.homeDistance * 0.35;
    const cur = this.camera.position.distanceTo(this.controls.target);
    if (Math.abs(cur - prev) < 0.01 || !this.interacted) {
      this.camera.position.copy(this.homePosition());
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
    const {design, colour} = this;
    const [front, back] = await Promise.all([
      drawFront(design, colour, this.text, this.texWidth),
      drawBack(colour, this.texWidth),
    ]);
    if (token !== this.buildToken) return; // a newer build started meanwhile

    const body = BODY[colour];
    const face = (side: typeof front) => {
      const data = this.tex(side.data, false);
      return new MeshPhysicalMaterial({
        map: this.tex(side.color, true),
        roughnessMap: data,
        metalnessMap: data,
        bumpMap: data,
        roughness: 1,
        metalness: 1,
        bumpScale: 0.8,
        clearcoat: body.clearcoat,
        clearcoatRoughness: 0.45,
      });
    };
    const sheet = new MeshPhysicalMaterial({
      color: new Color(body.color),
      roughness: body.roughness,
      metalness: 0,
      clearcoat: body.clearcoat * 0.5,
      clearcoatRoughness: 0.6,
    });

    const panel = new Mesh(panelGeometry(), [face(front), face(back), sheet]);
    const o = panelOrigin();
    panel.rotation.x = -TILT;
    panel.position.set(0, o.y, o.z);
    const foot = new Mesh(footGeometry(), sheet);

    this.disposeStand();
    this.meshes = [panel, foot];
    this.stand.add(panel, foot);

    // Centre the stand on the turntable's axis and stand it on the floor.
    this.stand.position.set(0, 0, 0);
    this.stand.updateMatrixWorld(true);
    const box = new Box3().setFromObject(this.stand);
    const c = box.getCenter(new Vector3());
    this.stand.position.set(-c.x, -c.y, -c.z);
    this.shadow.position.y = box.min.y - c.y - 0.005;

    if (!this.running && this.visible) this.setVisible(true);
    this.host.dispatchEvent(new CustomEvent('viewer-ready'));
  }

  private disposeStand() {
    const seen = new Set<unknown>();
    for (const mesh of this.meshes) {
      this.stand.remove(mesh);
      mesh.geometry.dispose();
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as MeshPhysicalMaterial[];
      for (const m of mats) {
        if (seen.has(m)) continue;
        seen.add(m);
        for (const t of [m.map, m.roughnessMap, m.metalnessMap, m.bumpMap]) {
          if (t && !seen.has(t)) {
            seen.add(t);
            t.dispose();
          }
        }
        m.dispose();
      }
    }
    this.meshes = [];
  }

  private tick() {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);

    // Intro: the board swings round to face you.
    if (this.intro > 0) {
      this.intro = this.reduced ? 0 : Math.max(0, this.intro - dt * 0.8);
    }
    const introEase = 1 - Math.pow(this.intro, 3);
    const introRot = (1 - introEase) * -1.6;

    this.turnAngle += (this.turnTarget - this.turnAngle) * Math.min(1, dt * 6);
    this.turntable.rotation.y = this.turnAngle + introRot;
    this.shadow.rotation.z = this.turntable.rotation.y;

    // Resume the slow orbit after a while without input.
    if (this.interacted && !this.controls.autoRotate && !this.reduced) {
      if (performance.now() - this.idleSince > 6000) this.controls.autoRotate = true;
    }

    this.controls.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
