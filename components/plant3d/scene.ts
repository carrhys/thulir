import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Light } from '@/lib/clock';
import type { Place } from '@/lib/places';
import type { Bloom, Branch } from '../plant-shape';
import { CharmMaker, type Charm } from './charms';
import { Bend, Stem, leafGeometry, petalGeometry, sepalGeometry } from './geometry';
import { DECOR, type Decor } from './decor';
import { makeGift, type Gift, type GiftObject } from './gifts';
import { makeRoom, type Room } from './places';
import * as tex from './textures';

export type Splash = 'water' | 'leaf' | 'bud' | 'flower';
export interface SceneInput {
  branches: Branch[];
  blooms: Bloom[];
  stage: 'fresh' | 'asleep' | 'faded' | 'dry';
  mood: tex.Mood;
  /** False while flowers are closed after a sleep. */
  flowersShown: boolean;
  /** What the plant's streaks have earned. */
  rewards?: readonly string[];
  /** Stories hung on the branches, newest first. */
  charms?: Charm[];
  /** Left beside the pot for the person looking, newest first. */
  gifts?: Gift[];
  /** The time of day where the other person is. */
  light?: Light;
  /** Where this person keeps the plant. */
  place?: Place;
  /** Pixels to keep clear above the plant for words. */
  heading?: number;
}
export type Touched = { kind: 'flower'; id: string } | { kind: 'charm'; id: string } | { kind: 'gift'; id: string } | { kind: 'thread'; id: string } | { kind: 'leaf' } | { kind: 'pot' };

const POSE = {
  fresh: { droop: 0, dry: 0, wall: '#86d3bf', sun: '#fff0d6', sunPower: 3.1, sky: 0.36 },
  asleep: { droop: 0.42, dry: 0, wall: '#7f8fce', sun: '#c3cdff', sunPower: 1.5, sky: 0.3 },
  faded: { droop: 0.58, dry: 0.45, wall: '#cdb878', sun: '#ffe0a8', sunPower: 2.5, sky: 0.32 },
  dry: { droop: 0.84, dry: 1, wall: '#cfa27f', sun: '#ffcf9e', sunPower: 2.5, sky: 0.32 },
} as const;

/** A plant that is awake stands in the other person's light. Asleep or dry, it keeps its own colours and only dims at night. */
const LIGHT: Record<Light, { sun: string; sunPower: number; sky: number; from: [number, number, number] }> = {
  morning: { sun: '#ffe9c4', sunPower: 3, sky: 0.36, from: [-4.6, 4.6, 4.8] },
  day: { sun: '#fff0d6', sunPower: 3.1, sky: 0.36, from: [-3.6, 6.2, 5.2] },
  evening: { sun: '#ffb676', sunPower: 2.9, sky: 0.3, from: [-5.4, 3.3, 4.4] },
  night: { sun: '#b9c8ff', sunPower: 1.55, sky: 0.24, from: [-3.2, 6.2, 5] },
};
/** Where gifts stand. Lamps earned by a long streak need the front of the floor, so then gifts move forward. */
const GIFT_SPOTS = [[-0.84, 0.66], [0.8, 0.78]] as const;
const POT_H = 0.86;
const SOIL_Y = 0.79;
const MAX_LEAVES = 14;
const MAX_FLOWERS = 4;
/** Petals sit in rings of five. A meeting starts with two rings, and each further talk that day adds one. */
const RING = [0.97, 0.74, 0.6, 0.48, 0.38];
const petalsOf = (f: Bloom) => 5 * ((f.special ? 2 : 1) + (f.more ?? 0));
/** Where along the branch each one hangs, newest first. */
const FRUIT_SPOTS = [0.6, 0.38, 0.84];
const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const rand = (n: number) => {
  const s = Math.sin(n * 91.345 + 47.853) * 43758.5453;
  return s - Math.floor(s);
};

/** A damped spring: where it is, how fast it moves. */
class Spring {
  x = 0;
  v = 0;
  constructor(readonly stiff = 90, readonly damp = 7) {}
  step(dt: number, to = 0) {
    this.v += (-this.stiff * (this.x - to) - this.damp * this.v) * dt;
    this.x += this.v * dt;
  }
  get moving() {
    return Math.abs(this.x) + Math.abs(this.v) > 0.004;
  }
}

interface LeafState {
  branch: number;
  k: number;
  dip: Spring;
  twist: Spring;
  tip: THREE.Vector3;
}
interface FlowerState {
  id: string;
  memberId: string;
  group: THREE.Group;
  petals: THREE.InstancedMesh;
  sepals: THREE.InstancedMesh;
  column: THREE.Group;
  uniforms: { uOpen: { value: number }; uOuter: { value: THREE.Color }; uEye: { value: THREE.Color }; uDry: { value: number } };
  open: number;
  size: number;
  nod: Spring;
  sway: Spring;
  special: boolean;
  /** How far it has filled out: moves toward target.more. */
  full: number;
  target: Bloom;
}
interface CharmState {
  charm: Charm;
  group: THREE.Group;
  hang: THREE.Group;
  size: number;
  swing: Spring;
  /** The middle of what you see, for touching. */
  heart: THREE.Vector3;
}
interface Limb {
  id: string;
  curve: Bend;
  stem: Stem;
  mesh: THREE.Mesh;
  push: { x: Spring; y: Spring; z: Spring };
  thread: THREE.Group;
  strands: THREE.Group;
  swing: Spring;
  threadMat: THREE.MeshStandardMaterial;
  leaves: number;
  side: number;
  data: Branch;
}

/**
 * Light through a thin leaf or petal: brighten it when the sun is behind it.
 * Without this, foliage lit from behind looks like painted card.
 */
const GLOW = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
    float behind = saturate(dot(-normal, directionalLights[0].direction));
    float ahead = pow(saturate(dot(-directionalLights[0].direction, normalize(vViewPosition)) * 0.5 + 0.5), 2.0);
    reflectedLight.directDiffuse += diffuseColor.rgb * glowTint * directionalLights[0].color * behind * (0.16 + 0.24 * ahead);
  #endif
`;

export class PlantScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  private readonly pot = new THREE.Group();
  private readonly plant = new THREE.Group();
  private readonly sun = new THREE.DirectionalLight('#fff0d6', 3.5);
  private room!: Room;
  private place!: Place;
  private readonly lime = tex.plaster();
  private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly lip: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly bounce = new THREE.HemisphereLight('#dff3ff', '#b0553c', 0.35);
  private readonly soil: THREE.MeshStandardMaterial;
  private readonly face = tex.face();
  private readonly gobo: THREE.InstancedMesh;

  private readonly leafMesh: THREE.InstancedMesh;
  private readonly curl: THREE.InstancedBufferAttribute;
  private readonly fallen: THREE.InstancedMesh;
  private readonly leafGeo = leafGeometry();
  private readonly petalGeo = petalGeometry();
  private readonly sepalGeo = sepalGeometry();
  private readonly petalTex = tex.petalTextures();
  private readonly stemMat: THREE.MeshStandardMaterial;
  private readonly sepalMat: THREE.MeshStandardMaterial;
  private readonly columnMat = new THREE.MeshStandardMaterial({ color: '#f3d480', roughness: 0.6 });
  private readonly antherMat = new THREE.MeshStandardMaterial({ color: '#f2b11d', roughness: 0.85 });
  private readonly antherGeo = new THREE.SphereGeometry(0.02, 8, 6);
  private readonly columnGeo = new THREE.CylinderGeometry(0.012, 0.024, 0.52, 8).translate(0, 0.26, 0);
  private readonly drops: THREE.InstancedMesh;
  private readonly pollen: THREE.InstancedMesh;
  private readonly dropState: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private readonly pollenState: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];

  private readonly trunkCurve = new Bend();
  private readonly trunk = new Stem(22, 12);
  private readonly limbs = new Map<string, Limb>();
  private leaves: LeafState[] = [];
  private flowers = new Map<string, FlowerState>();
  private readonly decor = new Map<string, Decor[]>();
  private readonly rim: THREE.MeshStandardMaterial;
  private readonly maker = new CharmMaker();
  private readonly charms = new Map<string, CharmState>();
  private readonly gifts = new Map<string, GiftObject & { size: number; heart: THREE.Vector3 }>();
  private loud = 0;
  private loudTo = 0;

  private input: SceneInput;
  private droop = 0;
  private dry = 0;
  private shown = 1;
  private total = 0;
  private wet = 0;
  private readonly turn = new Spring(22, 6);
  private readonly tilt = new Spring(120, 7);
  private readonly squash = new Spring(260, 11);
  private spin = 0;
  private blink = 0;
  private nextBlink = 2;
  private peek = 0;
  private look = new THREE.Vector2();
  private lookTo = new THREE.Vector2();
  private breeze = 0;
  private view = { y: 1.2, d: 8 };

  private readonly ray = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2(9, 9);
  private readonly pointerV = new THREE.Vector2();
  private down: { x: number; y: number; at: number; moved: boolean } | null = null;
  private touchedAt = -9;

  private frame = 0;
  private last = 0;
  private time = 0;
  private slow = 0;
  private seen = 0;
  private ratio: number;
  private visible = true;
  private readonly watch: IntersectionObserver;
  private readonly size: ResizeObserver;
  private readonly off = new AbortController();
  private lost = false;

  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly v3 = new THREE.Vector3();
  private readonly v4 = new THREE.Vector3();
  private readonly bloomUp = new THREE.Vector3();
  private readonly c1 = new THREE.Color();
  private readonly c2 = new THREE.Color();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    input: SceneInput,
    private readonly on: { ready: () => void; touch: (t: Touched, at: { x: number; y: number }) => void; lost: () => void },
    private readonly calm: boolean,
  ) {
    this.input = input;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.ratio = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const pm = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pm.fromScene(room, 0.05).texture;
    pm.dispose();

    /* ---- The room ---- */
    const lime = this.lime;
    const contact = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshBasicMaterial({ map: tex.contactShadow(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.014;
    this.scene.add(contact);

    this.sun.position.set(-3.6, 6.2, 5.2);
    this.sun.target.position.set(0, 1.1, 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = -3.4; cam.right = 3.4; cam.top = 3.6; cam.bottom = -3; cam.near = 1; cam.far = 16;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.018;
    this.sun.shadow.radius = 7;
    this.scene.add(this.sun, this.sun.target, this.bounce);

    /* ---- The pot ---- */
    const body = new THREE.LatheGeometry(
      Array.from({ length: 15 }, (_, i) => {
        const t = i / 14;
        return new THREE.Vector2(0.39 + 0.16 * t + 0.035 * Math.sin(t * Math.PI), 0.02 + t * (POT_H - 0.12));
      }), 72, Math.PI);
    const clay = new THREE.MeshStandardMaterial({ color: '#ab3a26', roughness: 0.72, normalMap: lime.normalMap, normalScale: new THREE.Vector2(0.35, 0.35), side: THREE.DoubleSide });
    this.rim = clay;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.385, 0.03, 56), clay);
    base.position.y = 0.015;
    const facePatch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.566, 0.506, 0.38, 36, 1, true, -0.62, 1.24),
      new THREE.MeshStandardMaterial({ map: this.face.texture, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3 }),
    );
    facePatch.position.y = 0.46;
    this.soil = new THREE.MeshStandardMaterial({ color: '#4a2f20', roughness: 1 });
    const ground = new THREE.CircleGeometry(0.55, 48, 0, Math.PI * 2);
    const soilGeo = new THREE.RingGeometry(0.001, 0.552, 56, 18);
    ground.dispose();
    const sp = soilGeo.getAttribute('position');
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i);
      const r = Math.hypot(x, y) / 0.552;
      sp.setZ(i, (1 - r * r) * 0.05 + (tex.fbm(x * 9 + 20, y * 9 + 20, 64, 3) - 0.5) * 0.09 * (1 - r ** 6));
    }
    soilGeo.computeVertexNormals();
    const soil = new THREE.Mesh(soilGeo, this.soil);
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = SOIL_Y - 0.02;
    const crumbs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.016, 0), this.soil, 90);
    for (let i = 0; i < 90; i++) {
      const a = rand(i) * 7, r = Math.sqrt(rand(i + 100)) * 0.5;
      this.m.compose(this.v1.set(Math.cos(a) * r, SOIL_Y + 0.012 + (1 - (r / 0.55) ** 2) * 0.035, Math.sin(a) * r), this.q.random(), this.v2.setScalar(0.5 + rand(i + 200) * 1.3));
      crumbs.setMatrixAt(i, this.m);
    }
    const bodyMesh = (this.body = new THREE.Mesh(body, clay));
    const rimMesh = (this.lip = new THREE.Mesh(new THREE.BufferGeometry(), clay));
    for (const o of [bodyMesh, rimMesh, base, soil, crumbs]) o.castShadow = o.receiveShadow = true;
    facePatch.receiveShadow = true;
    this.pot.add(bodyMesh, rimMesh, base, facePatch, soil, crumbs, this.plant);
    this.scene.add(this.pot);

    /* ---- The plant ---- */
    this.stemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, normalMap: tex.barkNormal(), normalScale: new THREE.Vector2(0.8, 0.8) });
    this.sepalMat = new THREE.MeshStandardMaterial({ color: '#4f8a3a', roughness: 0.65, side: THREE.DoubleSide });
    const trunk = new THREE.Mesh(this.trunk.geometry, this.stemMat);
    trunk.castShadow = trunk.receiveShadow = true;
    trunk.frustumCulled = false;
    this.plant.add(trunk);

    const leafTex = tex.leafTextures();
    const leafMat = new THREE.MeshPhysicalMaterial({
      ...leafTex, roughness: 0.46, side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.75, 0.75), clearcoat: 0.22, clearcoatRoughness: 0.42, envMapIntensity: 0.8,
    });
    leafMat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aCurl;')
        .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
          float reach = position.z;
          float edge = abs(position.x);
          transformed.x *= 1.0 - 0.4 * aCurl * smoothstep(0.1, 0.8, reach);
          transformed.y += aCurl * (edge * 0.95 * smoothstep(0.1, 0.5, reach) - 0.38 * reach * reach);
          transformed.z -= aCurl * 0.17 * reach * reach;
          transformed.x += aCurl * 0.06 * sin(reach * 5.0) * reach;`);
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nvec3 glowTint = vec3(1.25, 1.3, 0.55);${GLOW}`);
    };
    const room3 = MAX_LEAVES * 8 + 2;
    this.leafMesh = new THREE.InstancedMesh(this.leafGeo, leafMat, room3);
    this.curl = new THREE.InstancedBufferAttribute(new Float32Array(room3), 1);
    this.leafGeo.setAttribute('aCurl', this.curl);
    this.leafMesh.setColorAt(0, this.c1.set('#ffffff'));
    this.leafMesh.castShadow = this.leafMesh.receiveShadow = true;
    this.leafMesh.frustumCulled = false;
    this.plant.add(this.leafMesh);

    // Dry leaves on the floor. They appear only as the plant dries.
    const fallenGeo = this.leafGeo.clone();
    fallenGeo.setAttribute('aCurl', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 7 }, (_, i) => 0.25 + rand(i) * 0.3), 1));
    this.fallen = new THREE.InstancedMesh(fallenGeo, leafMat, 7);
    for (let i = 0; i < 7; i++) this.fallen.setColorAt(i, this.c1.set('#9c6234').offsetHSL(0, 0, (rand(i + 9) - 0.5) * 0.08));
    this.fallen.castShadow = this.fallen.receiveShadow = true;
    this.fallen.frustumCulled = false;
    this.scene.add(this.fallen);

    // Leaves outside the window: never in view, but their shadows cross the wall.
    const shadeMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    const shadeGeo = this.leafGeo.clone();
    shadeGeo.deleteAttribute('aCurl');
    this.gobo = new THREE.InstancedMesh(shadeGeo, shadeMat, 26);
    this.gobo.castShadow = true;
    this.gobo.frustumCulled = false;
    this.scene.add(this.gobo);

    const dropGeo = new THREE.SphereGeometry(0.022, 10, 8);
    this.drops = new THREE.InstancedMesh(dropGeo, new THREE.MeshPhysicalMaterial({ color: '#dff4ff', roughness: 0.05, transparent: true, opacity: 0.72, envMapIntensity: 1.8 }), 60);
    this.pollen = new THREE.InstancedMesh(new THREE.SphereGeometry(0.009, 6, 5), new THREE.MeshStandardMaterial({ color: '#ffd257', emissive: '#8a5a00', roughness: 0.8 }), 40);
    for (const [mesh, state, n] of [[this.drops, this.dropState, 60], [this.pollen, this.pollenState, 40]] as const) {
      for (let i = 0; i < n; i++) state.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 });
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.scene.add(mesh);
    }

    // The first picture is already grown: nothing should sprout just because a page opened.
    this.settle();
    const pose = this.lit();
    this.room.back.color.set(pose.wall);
    this.sun.position.set(...pose.from);
    this.droop = pose.droop;
    this.dry = pose.dry;
    this.shown = input.flowersShown ? 1 : 0;
    this.sun.intensity = pose.sunPower;
    this.sun.color.set(pose.sun);
    this.scene.environmentIntensity = pose.sky;
    this.sync(true);
    // Leaves make way for flowers, so the flowers need their places first.
    this.pose();
    this.fit(1);

    this.watch = new IntersectionObserver((seen) => {
      // A busy phone can report leaving and coming back together. Only the last one is true now.
      this.visible = seen.at(-1)!.isIntersecting;
      this.wake();
    });
    this.watch.observe(canvas);
    this.size = new ResizeObserver(() => this.resize());
    this.size.observe(canvas);
    this.listen();
    this.resize();
    this.draw(performance.now());
    on.ready();
    this.wake();
  }

  /* ---------- What the app calls ---------- */

  update(input: SceneInput) {
    this.input = input;
    if ((input.place ?? 'home') !== this.place) {
      this.settle();
      this.room.back.color.set(this.lit().wall);
      this.squash.v += 0.35;
    }
    this.sync(false);
    this.wake();
  }

  /** How loudly the plant is speaking, 0 to 1. Its mouth and leaves follow. */
  speak(level: number) {
    this.loudTo = clamp(level, 0, 1);
    this.wake();
  }

  splash(kind: Splash) {
    if (kind === 'water') {
      this.wet = 1;
      this.dropState.forEach((d, i) => {
        const a = rand(i + this.time) * 7, r = Math.sqrt(rand(i * 3 + this.time)) * 0.4;
        d.p.set(Math.cos(a) * r, SOIL_Y + 1.5 + rand(i * 7) * 0.4 + i * 0.045, Math.sin(a) * r);
        d.v.set(0, -0.6, 0);
        d.life = 1;
      });
      for (const l of this.leaves) l.dip.v += 1.5 + rand(l.k + l.branch) * 2.5;
    } else {
      for (const l of this.limbs.values()) {
        l.push.y.v += 0.5;
        l.push.x.v += (rand(l.leaves) - 0.5) * 0.6;
      }
      for (const l of this.leaves) l.dip.v -= 1.2 + rand(l.k) * 1.6;
      if (kind === 'flower') this.puff([...this.flowers.values()].at(-1));
    }
    this.squash.v += 0.35;
    this.wake();
  }

  /** Keyboard and screen reader users get the same small hello. */
  greet() {
    this.pat();
    this.wake();
  }

  dispose() {
    this.room.dispose();
    this.off.abort();
    cancelAnimationFrame(this.frame);
    this.watch.disconnect();
    this.size.disconnect();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.MeshPhysicalMaterial[]) {
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
        m.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  /* ---------- Growing ---------- */

  private sync(first: boolean) {
    const { branches, blooms } = this.input;
    this.syncRewards();
    for (const [id, limb] of this.limbs)
      if (!branches.some((b) => b.memberId === id)) {
        this.plant.remove(limb.mesh, limb.thread);
        limb.stem.geometry.dispose();
        this.limbs.delete(id);
      }
    branches.forEach((b, i) => {
      let limb = this.limbs.get(b.memberId);
      if (!limb) {
        const stem = new Stem(18, 9);
        const mesh = new THREE.Mesh(stem.geometry, this.stemMat);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        const { thread, strands, material } = makeThread();
        this.plant.add(mesh, thread);
        limb = {
          id: b.memberId, curve: new Bend(), stem, mesh, thread, strands, threadMat: material, data: b, side: 1,
          push: { x: new Spring(34, 3.4), y: new Spring(44, 4), z: new Spring(34, 3.4) }, swing: new Spring(30, 1.8),
          leaves: first ? b.leaves : 0,
        };
        this.limbs.set(b.memberId, limb);
      }
      limb.data = b;
      limb.side = i;
      limb.threadMat.color.set(b.colour);
    });

    // Two seed leaves at the top, then each branch's own.
    const want = 2 + branches.reduce((n, b) => n + Math.min(MAX_LEAVES, b.leaves), 0);
    const old = this.leaves;
    this.leaves = [];
    const keep = (branch: number, k: number) =>
      this.leaves.push(
        old.find((l) => l.branch === branch && l.k === k) ?? { branch, k, dip: new Spring(70 + rand(k + branch * 9) * 50, 5.5), twist: new Spring(80, 5), tip: new THREE.Vector3() },
      );
    keep(-1, 0);
    keep(-1, 1);
    branches.forEach((b, i) => {
      for (let k = 0; k < Math.min(MAX_LEAVES, b.leaves); k++) keep(i, k);
    });
    this.leafMesh.count = want;

    const show = new Set<string>();
    for (const b of branches) for (const f of blooms.filter((x) => x.memberId === b.memberId).slice(-MAX_FLOWERS)) show.add(f.id);
    for (const [id, f] of this.flowers)
      if (!show.has(id)) {
        this.dropFlower(f);
        this.flowers.delete(id);
      }
    for (const f of blooms) {
      if (!show.has(f.id)) continue;
      let state = this.flowers.get(f.id);
      if (!state) {
        state = this.makeFlower(f);
        state.size = first ? 1 : 0;
        state.full = f.more ?? 0;
        state.open = first && f.open && this.input.flowersShown ? 1 : 0;
        this.flowers.set(f.id, state);
      } else if (!first && f.colours.length > state.target.colours.length) {
        // The other person has just added their colour.
        state.nod.v += 2.4;
        this.puff(state);
      } else if (!first && (f.more ?? 0) > (state.target.more ?? 0)) {
        state.nod.v += 2.4;
        this.puff(state);
      }
      state.petals.count = petalsOf(f);
      state.target = f;
    }
    this.syncCharms(first);
    this.syncGifts(first);
  }

  private syncCharms(first: boolean) {
    const all = this.input.charms ?? [];
    const keep = this.input.branches.flatMap((b) => all.filter((c) => c.memberId === b.memberId).slice(0, FRUIT_SPOTS.length));
    for (const [id, c] of this.charms)
      if (!keep.some((k) => k.id === id)) {
        this.plant.remove(c.group);
        this.charms.delete(id);
      }
    for (const charm of keep) {
      let c = this.charms.get(charm.id);
      if (!c) {
        c = { charm, ...this.maker.make(charm.kind), size: first ? 1 : 0, swing: new Spring(26, 1.6), heart: new THREE.Vector3() };
        if (!first) c.swing.v = 3;
        this.plant.add(c.group);
        this.charms.set(charm.id, c);
      }
      c.charm = charm;
    }
  }

  private syncGifts(first: boolean) {
    const keep = (this.input.gifts ?? []).slice(0, GIFT_SPOTS.length);
    for (const [id, g] of this.gifts)
      if (!keep.some((k) => k.id === id)) {
        this.scene.remove(g.object);
        this.gifts.delete(id);
      }
    const rewards = this.input.rewards ?? [];
    keep.forEach((k, i) => {
      let g = this.gifts.get(k.id);
      if (!g) {
        g = { ...makeGift(k.kind), size: first ? 1 : 0, heart: new THREE.Vector3() };
        this.scene.add(g.object);
        this.gifts.set(k.id, g);
      }
      const [x, z] = GIFT_SPOTS[i]!;
      const taken = rewards.includes('lamps') || (x > 0 && rewards.includes('lamp'));
      g.object.position.set(taken ? x * 0.62 : x, 0, taken ? z + 0.62 : z);
      g.heart.copy(g.object.position).setY(0.16);
    });
  }

  /** Sets the plant down in another place, in the pot that belongs there. */
  private settle() {
    this.room?.dispose();
    this.place = this.input.place ?? 'home';
    this.room = makeRoom(this.place, this.lime);
    this.scene.add(this.room.group);
    this.body.material = this.room.paint;
    this.lip.geometry.dispose();
    this.lip.geometry = new THREE.LatheGeometry(new THREE.SplineCurve(this.room.rim.shape.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(36), 72);
    this.bounce.groundColor.set(this.room.bounce);
    this.gobo.visible = this.room.leafShade;
    this.syncRewards();
  }

  /** The colours of the room now. */
  private lit() {
    const p = POSE[this.input.stage], l = LIGHT[this.input.light ?? 'day'];
    if (this.input.stage === 'fresh') return { ...p, ...l, wall: this.room.walls[this.input.light ?? 'day'] };
    return this.input.light === 'night' ? { ...p, sunPower: p.sunPower * 0.72, sky: p.sky * 0.8, from: l.from } : { ...p, from: l.from };
  }

  private syncRewards() {
    const have = this.input.rewards ?? [];
    for (const id of have) {
      if (this.decor.has(id) || !DECOR[id]) continue;
      const made = DECOR[id]!();
      for (const d of made) (d.onPot ? this.pot : this.scene).add(d.object);
      this.decor.set(id, made);
    }
    const { color, roughness } = this.room.rim;
    this.rim.setValues({ color, roughness, metalness: 0, envMapIntensity: 1 });
    if (have.includes('brass')) this.rim.setValues({ color: '#d8a544', metalness: 0.92, roughness: 0.3, envMapIntensity: 1.7 });
    const gold = have.includes('kolam');
    this.room.kolam.visible = this.room.drawn || gold;
    this.room.kolam.material.color.set(gold ? '#ffc83d' : '#ffffff');
  }

  private makeFlower(f: Bloom): FlowerState {
    const uniforms = {
      uOpen: { value: 0 }, uDry: { value: 0 },
      uOuter: { value: new THREE.Color(f.colours[0]) }, uEye: { value: this.eye(f).clone() },
    };
    const patchVertex = (s: { vertexShader: string; uniforms: Record<string, unknown> }) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uOpen; attribute vec3 aShut; attribute vec3 aShutNormal;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(aShutNormal, objectNormal, uOpen));')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(aShut, position, uOpen);');
    };
    const mat = new THREE.MeshPhysicalMaterial({
      ...this.petalTex, roughness: 0.62, side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.4, 0.4), sheen: 0.45, sheenRoughness: 0.55, envMapIntensity: 0.75,
    });
    mat.onBeforeCompile = (s) => {
      patchVertex(s);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uOuter; uniform vec3 uEye; uniform float uDry; uniform float uOpen;')
        .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
          float across = abs(vMapUv.x - 0.5) * 2.0;
          float streak = 0.07 * sin((vMapUv.x - 0.5) * 46.0 / (0.4 + vMapUv.y));
          float heart = 1.0 - smoothstep(0.4, 0.66, vMapUv.y + streak + across * 0.1);
          vec3 petal = mix(uOuter, uEye, heart);
          petal *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.2, vMapUv.y)) * uOpen;
          petal = mix(petal, vec3(0.30, 0.15, 0.07) + petal * 0.22, uDry * 0.75);
          diffuseColor.rgb *= petal;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nvec3 glowTint = vec3(1.35);${GLOW}`);
    };
    mat.customProgramCacheKey = () => 'petal';
    const petals = new THREE.InstancedMesh(this.petalGeo, mat, RING.length * 5);
    for (let i = 0; i < RING.length * 5; i++) {
      const ring = Math.floor(i / 5);
      this.q.setFromAxisAngle(UP, ((i % 5) + (ring % 2 ? 0.5 : 0)) * ((Math.PI * 2) / 5) + (rand(i + f.id.length) - 0.5) * 0.12);
      this.m.compose(this.v1.set(0, ring * 0.03, 0), this.q, this.v2.setScalar(RING[ring]! + (ring ? 0 : rand(i) * 0.08)));
      petals.setMatrixAt(i, this.m);
    }
    const shade = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    shade.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uOpen; attribute vec3 aShut;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(aShut, position, uOpen);');
    };
    shade.customProgramCacheKey = () => 'petal-shade';
    petals.customDepthMaterial = shade;
    const sepals = new THREE.InstancedMesh(this.sepalGeo, this.sepalMat, 5);
    for (let i = 0; i < 5; i++) {
      this.m.makeRotationY((i + 0.5) * ((Math.PI * 2) / 5));
      sepals.setMatrixAt(i, this.m);
    }
    const column = new THREE.Group();
    const anthers = new THREE.InstancedMesh(this.antherGeo, this.antherMat, 34);
    for (let i = 0; i < 34; i++) {
      const t = i / 34, a = i * 2.4;
      this.m.compose(this.v1.set(Math.cos(a) * 0.052, 0.27 + t * 0.26, Math.sin(a) * 0.052), this.q.identity(), this.v2.setScalar(0.75 + rand(i) * 0.5));
      anthers.setMatrixAt(i, this.m);
    }
    column.add(new THREE.Mesh(this.columnGeo, this.columnMat), anthers);
    const group = new THREE.Group();
    group.add(petals, sepals, column);
    for (const o of [petals, sepals, anthers]) {
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
    }
    this.plant.add(group);
    return { id: f.id, memberId: f.memberId, group, petals, sepals, column, uniforms, open: 0, size: 0, nod: new Spring(60, 3.6), sway: new Spring(60, 3.6), special: f.special, full: 0, target: f };
  }
  /** With one colour the throat is a deeper shade of it; a second person's colour replaces it. */
  private eye(f: Bloom) {
    this.c2.set(f.colours[1] ?? f.colours[0]!);
    return f.colours[1] ? this.c2 : this.c2.multiplyScalar(0.55);
  }
  private dropFlower(f: FlowerState) {
    this.plant.remove(f.group);
    (f.petals.material as THREE.Material).dispose();
    f.petals.customDepthMaterial?.dispose();
  }

  /* ---------- Touch ---------- */

  private listen() {
    const el = this.canvas;
    const opt = { signal: this.off.signal };
    const place = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = 1 - ((e.clientY - r.top) / r.height) * 2;
      if (this.pointer.x < 5) this.pointerV.set(x - this.pointer.x, y - this.pointer.y);
      this.pointer.set(x, y);
      this.lookTo.set(clamp(x * 1.6, -1, 1), clamp(-(y + 0.45) * 1.4, -1, 1));
    };
    el.addEventListener('pointerdown', (e) => {
      this.pointer.set(9, 9);
      place(e);
      this.down = { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: false };
      if (e.pointerType === 'mouse') el.setPointerCapture(e.pointerId);
      this.wake();
    }, opt);
    el.addEventListener('pointermove', (e) => {
      const before = this.pointer.x;
      place(e);
      this.touchedAt = this.time;
      if (this.down) {
        if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 9) this.down.moved = true;
        if (this.down.moved && before < 5) this.spin = clamp(this.spin + this.pointerV.x * 1.9, -1, 1);
      }
      this.brush();
      this.wake();
    }, opt);
    const end = (e: PointerEvent) => {
      if (this.down && !this.down.moved && e.type === 'pointerup' && e.timeStamp - this.down.at < 600) this.tap(e);
      this.down = null;
      // Let go and the pot turns back to face you.
      this.turn.v += this.pointerV.x * 6;
      this.spin = 0;
      if (e.pointerType !== 'mouse') this.leaveAlone();
      this.wake();
    };
    el.addEventListener('pointerup', end, opt);
    el.addEventListener('pointercancel', end, opt);
    el.addEventListener('pointerleave', () => this.leaveAlone(), opt);
    el.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.on.lost();
    }, opt);
    document.addEventListener('visibilitychange', () => this.wake(), opt);
  }
  private leaveAlone() {
    this.pointer.set(9, 9);
    this.pointerV.set(0, 0);
    this.lookTo.set(0, 0);
  }

  /** Leaves near the finger are pushed the way it moves, then spring back. */
  private brush() {
    const speed = Math.min(0.2, this.pointerV.length());
    if (speed < 0.002) return;
    this.ray.setFromCamera(this.pointer, this.camera);
    const branchPush = new Map<number, number>();
    for (const l of this.leaves) {
      const d = this.ray.ray.distanceToPoint(this.world(l.tip));
      if (d > 0.3) continue;
      const near = (1 - d / 0.3) ** 2;
      l.dip.v += clamp(-this.pointerV.y * 130, -9, 9) * near + speed * 22 * near;
      l.twist.v += clamp(this.pointerV.x * 150, -9, 9) * near;
      branchPush.set(l.branch, (branchPush.get(l.branch) ?? 0) + near);
    }
    for (const c of this.charms.values())
      if (this.ray.ray.distanceToPoint(this.world(c.heart)) < 0.26) c.swing.v += clamp(this.pointerV.x * 60, -4, 4);
    const limbs = [...this.limbs.values()];
    for (const [i, amount] of branchPush) {
      const limb = limbs[i];
      if (!limb) continue;
      const a = Math.min(1.4, amount);
      limb.push.x.v += this.pointerV.x * 5 * a;
      limb.push.y.v += this.pointerV.y * 4 * a;
      limb.swing.v += this.pointerV.x * 24 * a;
    }
    for (const f of this.flowers.values()) {
      const d = this.ray.ray.distanceToPoint(this.world(f.group.position));
      if (d < 0.34) {
        f.nod.v += clamp(-this.pointerV.y * 60, -4, 4) * (1 - d / 0.34);
        f.sway.v += clamp(this.pointerV.x * 60, -4, 4) * (1 - d / 0.34);
      }
    }
  }
  private world(p: THREE.Vector3) {
    return this.v4.copy(p).applyMatrix4(this.pot.matrixWorld);
  }

  private tap(e: PointerEvent) {
    this.ray.setFromCamera(this.pointer, this.camera);
    const r = this.canvas.getBoundingClientRect();
    const at = { x: e.clientX - r.left, y: e.clientY - r.top };
    let best: { d: number; run: () => Touched } | null = null;
    const offer = (p: THREE.Vector3, reach: number, run: () => Touched) => {
      const d = this.ray.ray.distanceToPoint(this.world(p)) / reach;
      if (d < 1 && (!best || d < best.d)) best = { d, run };
    };
    for (const f of this.flowers.values())
      offer(f.group.position, 0.27, () => {
        f.nod.v += 5;
        f.sway.v += (this.pointer.x > 0 ? 1 : -1) * 2;
        if (f.open > 0.5) this.puff(f);
        return { kind: 'flower', id: f.id };
      });
    // Gifts stand on the floor, not on the pot, so they do not turn with it.
    for (const [id, g] of this.gifts)
      if (this.ray.ray.distanceToPoint(g.heart) < 0.24) {
        best = { d: -1, run: () => ({ kind: 'gift', id }) };
      }
    for (const c of this.charms.values())
      offer(c.heart, 0.17, () => {
        c.swing.v += 7;
        return { kind: 'charm', id: c.charm.id };
      });
    if (!best)
      for (const l of this.limbs.values())
        offer(l.thread.position, 0.17, () => {
          l.swing.v += 9;
          l.push.y.v -= 0.5;
          return { kind: 'thread', id: l.id };
        });
    if (!best)
      for (const l of this.leaves)
        offer(l.tip, 0.22, () => {
          l.dip.v += 10;
          l.twist.v += 5;
          for (const o of this.leaves) if (o !== l && o.branch === l.branch) o.dip.v += 2.2;
          return { kind: 'leaf' };
        });
    const hit = best as { run: () => Touched } | null;
    if (hit) this.on.touch(hit.run(), at);
    else if (this.ray.intersectObject(this.pot, true).length) {
      this.pat();
      this.on.touch({ kind: 'pot' }, at);
    }
    if (hit && navigator.vibrate && !this.calm) navigator.vibrate(8);
  }

  /** A pat on the pot: it hops, blinks and the whole plant shivers. Asleep, it opens an eye. */
  private pat() {
    this.squash.v += 2.4;
    this.tilt.v += (rand(this.time) > 0.5 ? 1 : -1) * 0.7;
    this.blink = 1;
    if (this.input.mood === 'sleepy') this.peek = 1.6;
    for (const l of this.limbs.values()) {
      l.push.x.v += (rand(l.leaves + this.time) - 0.5) * 1.6;
      l.push.y.v -= 0.5;
      l.swing.v += 4;
    }
    for (const l of this.leaves) l.dip.v += (rand(l.k * 3 + this.time) - 0.3) * 7;
  }
  private puff(f?: FlowerState) {
    if (!f) return;
    const from = this.world(f.group.position).clone();
    this.v3.set(0, 1, 0).applyQuaternion(f.group.quaternion);
    from.addScaledVector(this.v3, 0.14);
    this.pollenState.forEach((p, i) => {
      p.p.copy(from);
      p.v.set(rand(i + this.time) - 0.5, rand(i * 2 + this.time) * 0.8, rand(i * 3 + this.time) - 0.2).multiplyScalar(0.9).addScaledVector(this.v3, 0.35);
      p.life = 0.8 + rand(i) * 0.9;
    });
  }

  /* ---------- Drawing ---------- */

  private wake() {
    if (this.frame || this.lost) return;
    if (!this.visible || document.hidden) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }
  private readonly loop = (now: number) => {
    this.frame = 0;
    if (!this.visible || document.hidden || this.lost) return;
    const busy = this.time - this.touchedAt < 2 || this.busy();
    // With reduced motion the plant rests completely between changes.
    if (this.calm && !busy) {
      this.draw(now);
      return;
    }
    this.frame = requestAnimationFrame(this.loop);
    if (!busy && now - this.last < 30) return;
    this.draw(now);
  };
  private busy() {
    const p = POSE[this.input.stage];
    if (Math.abs(this.droop - p.droop) + Math.abs(this.dry - p.dry) > 0.004) return true;
    if (Math.abs(this.shown - (this.input.flowersShown ? 1 : 0)) > 0.004) return true;
    if (this.squash.moving || this.tilt.moving || this.turn.moving || this.drops.visible || this.pollen.visible || this.peek > 0 || this.loud > 0.01 || this.loudTo > 0) return true;
    for (const c of this.charms.values()) if (c.size < 0.99 || c.swing.moving) return true;
    for (const g of this.gifts.values()) if (g.size < 0.99) return true;
    for (const l of this.limbs.values()) if (Math.abs(l.leaves - l.data.leaves) > 0.01 || l.swing.moving) return true;
    for (const f of this.flowers.values()) if (f.size < 0.99 || Math.abs(f.full - (f.target.more ?? 0)) > 0.01 || Math.abs(f.open - (f.target.open ? this.shown : 0)) > 0.01 || f.nod.moving) return true;
    return false;
  }

  private draw(now: number) {
    const raw = (now - this.last) / 1000;
    this.last = now;
    const dt = clamp(raw, 0, 0.05);
    // Slow phone: give up sharpness first, then shadows.
    if (this.visible && raw > 0.001 && raw < 0.5) {
      this.seen++;
      this.slow = lerp(this.slow, raw, 0.06);
      if (this.seen > 60 && this.slow > 0.05) {
        this.seen = 0;
        if (this.ratio > 1) {
          this.ratio = Math.max(1, this.ratio * 0.7);
          this.renderer.setPixelRatio(this.ratio);
          this.resize(false);
        } else if (this.sun.shadow.mapSize.x > 1024) {
          this.sun.shadow.mapSize.set(1024, 1024);
          this.sun.shadow.map?.dispose();
          this.sun.shadow.map = null;
        }
      }
    }
    // Springs are stiff, so take them in short steps.
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    for (let i = 0; i < steps; i++) this.move(dt / steps);
    this.pose();
    this.fit(1 - Math.exp(-dt * 2.2));
    this.renderer.render(this.scene, this.camera);
  }

  private move(dt: number) {
    this.time += dt;
    const p = this.lit();
    const ease = this.calm ? 1 : 1 - Math.exp(-dt * 1.7);
    this.droop += (p.droop - this.droop) * ease;
    this.dry += (p.dry - this.dry) * ease;
    this.shown += ((this.input.flowersShown ? 1 : 0) - this.shown) * ease;
    this.wet = Math.max(0, this.wet - dt * 0.09);
    this.breeze = this.calm ? 0 : 1 - this.droop * 0.55;
    this.sun.intensity += (p.sunPower - this.sun.intensity) * ease;
    this.sun.color.lerp(this.c1.set(p.sun), ease);
    this.sun.position.lerp(this.v1.set(...p.from), ease);
    this.room.back.color.lerp(this.c1.set(p.wall), ease);
    this.scene.environmentIntensity += (p.sky - this.scene.environmentIntensity) * ease;
    this.soil.color.set('#4a2f20').lerp(this.c1.set('#1f120b'), this.wet).lerp(this.c1.set('#8a6a50'), this.dry * 0.6 * (1 - this.wet));
    this.soil.roughness = 1 - this.wet * 0.55;

    this.turn.step(dt, this.down?.moved ? this.spin : 0);
    this.tilt.step(dt);
    this.squash.step(dt);
    for (const l of this.limbs.values()) {
      l.leaves += (l.data.leaves - l.leaves) * (this.calm ? 1 : 1 - Math.exp(-dt * 1.5));
      l.push.x.step(dt);
      l.push.y.step(dt);
      l.push.z.step(dt);
      l.swing.step(dt);
    }
    for (const l of this.leaves) {
      l.dip.step(dt);
      l.twist.step(dt);
    }
    for (const f of this.flowers.values()) {
      const grow = this.calm ? 1 : 1 - Math.exp(-dt * 1.6);
      f.size += (1 - f.size) * grow;
      f.open += ((f.target.open ? this.shown : 0) - f.open) * grow;
      f.full += ((f.target.more ?? 0) - f.full) * grow;
      f.nod.step(dt);
      f.sway.step(dt);
      f.uniforms.uDry.value = this.dry;
      f.uniforms.uOuter.value.lerp(this.c1.set(f.target.colours[0]!), grow);
      f.uniforms.uEye.value.lerp(this.eye(f.target), grow);
    }

    for (const g of this.gifts.values()) {
      g.size += (1 - g.size) * (this.calm ? 1 : 1 - Math.exp(-dt * 3));
      g.object.scale.setScalar(Math.max(0.001, easeOut(g.size)));
    }
    for (const c of this.charms.values()) {
      c.size += (1 - c.size) * (this.calm ? 1 : 1 - Math.exp(-dt * 2));
      c.swing.step(dt);
    }
    this.loud += (this.loudTo - this.loud) * (1 - Math.exp(-dt * 22));

    this.nextBlink -= dt;
    this.peek = Math.max(0, this.peek - dt);
    if (this.nextBlink < 0 && !this.calm) {
      this.blink = 1;
      this.nextBlink = 2.5 + rand(this.time) * 4;
    }
    this.blink = Math.max(0, this.blink - dt * 6);
    this.look.lerp(this.lookTo, 1 - Math.exp(-dt * 8));

    let any = false;
    for (const d of this.dropState) {
      if (d.life <= 0) continue;
      d.v.y -= 6.5 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < SOIL_Y + 0.03) d.life = 0;
      else any = true;
    }
    this.drops.visible = any;
    any = false;
    for (const d of this.pollenState) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.v.multiplyScalar(1 - 2.2 * dt);
      d.v.y -= 0.35 * dt;
      d.v.x += Math.sin(this.time * 3 + d.life * 20) * 0.25 * dt;
      d.p.addScaledVector(d.v, dt);
      any = true;
    }
    this.pollen.visible = any;
  }

  private pose() {
    const { droop, dry, time, v1, v2, v3 } = this;
    const wind = (n: number) => (Math.sin(time * 0.9 + n) * 0.6 + Math.sin(time * 2.1 + n * 2.7) * 0.3) * this.breeze;
    const limbs = [...this.limbs.values()];
    const total = limbs.reduce((n, l) => n + l.leaves, 0);
    this.total = total;

    this.pot.rotation.set(0, this.turn.x, this.tilt.x * 0.12);
    const hop = clamp(this.squash.x + (this.calm ? 0 : this.loud * 0.05), -0.12, 0.12);
    this.pot.scale.set(1 - hop * 0.35, 1 + hop * 0.6, 1 - hop * 0.35);

    // Trunk
    const tall = 0.42 + 1.0 * (1 - Math.exp(-total / 16));
    const lean = wind(0) * 0.012 * (1 + tall);
    this.trunkCurve.a.set(0, SOIL_Y - 0.03, 0);
    this.trunkCurve.c.set(-0.13, SOIL_Y + tall * 0.5, 0.03);
    this.trunkCurve.b.set(0.03 + lean + droop * 0.05, SOIL_Y + tall * (1 - 0.07 * droop), 0.02);
    const thick = 0.015 + 0.02 * (1 - Math.exp(-total / 20));
    const woody = 1 - Math.exp(-total / 14);
    const stemColour = (young: number, out: THREE.Color) =>
      out.set('#6f9a4a').lerp(this.c2.set('#76583c'), (1 - young) * woody).lerp(this.c2.set('#75553a'), dry * 0.9);
    this.trunk.bend(this.trunkCurve, (t) => thick * (1.3 - 0.95 * t) + 0.012 * Math.exp(-t * 14), (t, c) => stemColour(t * 0.8, c));

    // Branches
    const n = limbs.length;
    limbs.forEach((l, i) => {
      const f = n <= 2 ? 0.93 - i * 0.17 : 0.96 - (i * 0.6) / (n - 1);
      // Two people face each other; a family spirals round the trunk.
      const az = n <= 2 ? (i === 0 ? Math.PI - 0.3 : 0.28) : 2.75 + i * 2.4;
      const long = l.leaves > 0.02 ? 0.36 + 0.92 * (1 - Math.exp(-l.leaves / 9)) : 0.2;
      const lift = n <= 2 ? 0.86 : 0.92 - 0.12 * Math.floor(i / 2);
      const dx = Math.cos(az), dz = Math.sin(az) * 0.8;
      const a = this.trunkCurve.at(f, l.curve.a);
      const px = l.push.x.x * long * 0.7 + wind(i * 2.3) * 0.02 * long;
      const py = l.push.y.x * long * 0.7 + wind(i * 1.7 + 1) * 0.012 * long;
      const pz = l.push.z.x * long * 0.7 + wind(i * 3.1 + 2) * 0.02 * long;
      const out = 0.7 + 0.18 * droop;
      l.curve.b.set(a.x + dx * long * out + px, a.y + long * (lift - 1.12 * droop) + py, a.z + dz * long * out + pz);
      l.curve.c.set(a.x + dx * long * (0.52 + 0.14 * droop) + px * 0.4, a.y + long * (0.22 + 0.22 * droop) + py * 0.4, a.z + dz * long * (0.5 + 0.14 * droop) + pz * 0.4);
      const r = 0.01 + Math.min(0.013, l.leaves * 0.0011);
      l.stem.bend(l.curve, (t) => r * (1.4 - 0.95 * t), (t, c) => stemColour(0.45 + t * 0.55, c));

      l.curve.at(0.2, l.thread.position);
      l.curve.along(0.2, v1);
      l.thread.quaternion.setFromUnitVectors(UP, v1);
      l.thread.scale.setScalar(r / 0.02);
      // Loose ends hang straight down whatever the branch does.
      l.strands.quaternion.copy(l.thread.quaternion).invert();
      this.q.setFromAxisAngle(v2.set(0, 0, 1), clamp(l.swing.x, -0.9, 0.9) + wind(i + 5) * 0.12);
      l.strands.quaternion.multiply(this.q);
    });

    // Leaves
    const size = 0.55 + 0.03 * Math.exp(-total / 9);
    const colours = this.leafMesh;
    this.leaves.forEach((l, index) => {
      const limb = limbs[l.branch];
      let grown = 1, rank = 1, tender = 1;
      if (limb) {
        const have = Math.min(MAX_LEAVES, limb.leaves);
        grown = clamp(have - l.k, 0, 1);
        rank = l.k / Math.max(1, have);
        tender = clamp(1.35 - (have - 1 - l.k) * 0.8, 0, 1);
        const t = 0.24 + (0.66 * (l.k + 0.9)) / (have + 0.35);
        limb.curve.at(t, v1);
        limb.curve.along(t, v2);
        // Each leaf sits about 137 degrees round from the last, as on a real stem.
        v3.set(0, 1, 0).cross(v2).normalize();
        this.q.setFromAxisAngle(v2, l.k * 2.399 + limb.side * 1.3 + 0.4);
        v3.applyQuaternion(this.q);
        v3.multiplyScalar(0.95).addScaledVector(v2, 0.5 + 0.35 * rank);
        v3.y += 0.22;
        v3.z += 0.18;
      } else {
        this.trunkCurve.at(1, v1);
        const side = l.k ? 1 : -1;
        v3.set(side * 0.72, 0.85, l.k ? 0.35 : 0.2);
        tender = 0.45 * Math.exp(-total / 12);
        rank = 0.75;
      }
      v3.normalize();
      v3.y -= droop * (1.15 + 0.35 * rand(index));
      v3.y -= l.dip.x * 0.16;
      v3.normalize();
      // Leaves part round an open flower instead of growing through it.
      const reach = size * 1.05;
      for (const f of this.flowers.values()) {
        const wide = f.group.scale.x * 1.1;
        this.v4.copy(v1).addScaledVector(v3, reach).sub(f.group.position);
        this.bloomUp.set(0, 1, 0).applyQuaternion(f.group.quaternion);
        const ahead = this.v4.dot(this.bloomUp) + 0.16;
        const aside = Math.sqrt(Math.max(0, this.v4.lengthSq() - (ahead - 0.16) ** 2));
        if (ahead > 0 && aside < wide + reach * 0.75) v3.addScaledVector(this.bloomUp, (-ahead / reach) * easeOut(f.size));
      }
      v3.normalize();

      // Face the sky, except where that is already the way it points.
      const face = this.v4.set(0, 1, 0.28);
      face.addScaledVector(v3, -face.dot(v3));
      if (face.lengthSq() < 0.02) face.set(0, 0.2, 1).addScaledVector(v3, -v3.z);
      face.normalize();
      const right = v2.crossVectors(face, v3);
      this.m.makeBasis(right, face, v3);
      this.q.setFromRotationMatrix(this.m);
      this.q2.setFromAxisAngle(this.v4.set(0, 0, 1), l.twist.x * 0.13 + wind(index * 1.3) * 0.09 + (rand(index + 5) - 0.5) * 0.5);
      this.q.multiply(this.q2);
      this.q2.setFromAxisAngle(this.v4.set(1, 0, 0), wind(index * 0.9 + 3) * 0.05);
      this.q.multiply(this.q2);
      const s = size * (0.84 + rand(index + 11) * 0.34) * (1 - tender * 0.18) * easeOut(grown);
      this.m.compose(v1, this.q, v2.setScalar(Math.max(0.0001, s)));
      colours.setMatrixAt(index, this.m);
      l.tip.copy(v1).addScaledVector(v3, s * 0.55);

      // Low leaves go first, so a fading plant still holds green at its tips.
      const brown = clamp(dry * 1.7 - rank * 0.7, 0, 1);
      this.c1.set('#69a83f').offsetHSL((rand(index + 21) - 0.5) * 0.025, 0, (rand(index + 31) - 0.5) * 0.05);
      this.c1.lerp(this.c2.set('#c3cf5a'), tender * 0.7);
      this.c1.lerp(this.c2.set('#c0a24a'), clamp(brown * 2, 0, 1) * 0.8).lerp(this.c2.set('#b57743'), clamp(brown * 2 - 1, 0, 1));
      colours.setColorAt(index, this.c1);
      // New leaves unroll as they grow.
      this.curl.setX(index, clamp(brown * (0.55 + rand(index + 41) * 0.4) + (1 - grown) * 0.8 + droop * 0.14 + tender * 0.08, 0, 1.1));
    });
    colours.instanceMatrix.needsUpdate = true;
    colours.instanceColor!.needsUpdate = true;
    this.curl.needsUpdate = true;

    // Flowers: the newest at the tip, older ones further in.
    limbs.forEach((l) => {
      const mine = [...this.flowers.values()].filter((f) => f.memberId === l.id).reverse();
      const long = l.curve.a.distanceTo(l.curve.b);
      mine.forEach((f, k) => {
        const t = Math.max(0.2, 1 - k * Math.max(0.24, 0.36 / Math.max(0.2, long)));
        l.curve.at(t, v1);
        l.curve.along(t, v2);
        const flip = k % 2 ? 1 : -1;
        v3.copy(v2).multiplyScalar(0.55).add(this.v4.set(flip * 0.32 * (k ? 1 : 0.2), 0.32 - droop * 1.25, 0.85));
        v3.normalize();
        this.q.setFromUnitVectors(UP, v3);
        this.q2.setFromAxisAngle(this.v4.set(1, 0, 0), f.nod.x * 0.2 + wind(k + 7) * 0.05);
        this.q.multiply(this.q2);
        this.q2.setFromAxisAngle(this.v4.set(0, 0, 1), f.sway.x * 0.2 + wind(k + 9) * 0.05);
        this.q.multiply(this.q2);
        const s = (f.special ? 0.33 : 0.29) * (k ? 0.88 : 1) * easeOut(f.size) * (0.9 + 0.1 * f.open) * (1 + 0.07 * f.full);
        f.group.position.copy(v1).addScaledVector(v3, k ? 0.19 : 0.05);
        f.group.quaternion.copy(this.q);
        f.group.scale.setScalar(Math.max(0.0001, s));
        // A tap makes petals flex as well as nod.
        f.uniforms.uOpen.value = clamp(easeOut(f.open) - Math.abs(f.nod.x) * 0.12, 0, 1);
        f.sepals.scale.set(1 + 0.3 * f.open, 1 - 0.75 * f.open, 1 + 0.3 * f.open);
        f.sepals.position.y = -0.02 - 0.03 * f.open;
        f.column.visible = f.open > 0.15;
        f.column.scale.setScalar(clamp(f.open * 1.3 - 0.3, 0.001, 1));
      });
    });
    // Fruit hangs from the newest spot inwards.
    limbs.forEach((l) => {
      (this.input.charms ?? []).filter((c) => c.memberId === l.id).slice(0, FRUIT_SPOTS.length).forEach((charm, k) => {
        const c = this.charms.get(charm.id);
        if (!c) return;
        const t = FRUIT_SPOTS[k]!;
        l.curve.at(t, c.group.position);
        l.curve.along(t, v1);
        const s = easeOut(c.size) * (0.8 + 0.2 * clamp(l.leaves / 6, 0, 1));
        c.group.scale.setScalar(Math.max(0.0001, s));
        c.group.quaternion.setFromUnitVectors(UP, v1);
        c.hang.quaternion.copy(c.group.quaternion).invert();
        const sway = clamp(c.swing.x, -0.8, 0.8) + wind(k * 1.9 + l.side * 2.3) * 0.1;
        this.q.setFromAxisAngle(v2.set(0, 0, 1), sway);
        c.hang.quaternion.multiply(this.q);
        // In front of the branch, so leaves behind it do not hide it.
        c.group.position.z += 0.05;
        c.heart.copy(c.group.position);
        c.heart.y -= 0.22 * s;
      });
    });
    this.sepalMat.color.set('#4f8a3a').lerp(this.c2.set('#8a6237'), dry);

    this.fallen.visible = dry > 0.05 && total > 0;
    if (this.fallen.visible)
      for (let i = 0; i < 7; i++) {
        const here = clamp(dry * 2 - i * 0.15, 0, 1);
        const a = 0.35 + i * 0.44 + rand(i) * 0.3;
        const r = 0.75 + rand(i + 3) * 0.6;
        const high = (1 - here) ** 2 * 1.6;
        this.q.setFromEuler(new THREE.Euler(high * 3, a * 5 + high * 2, (rand(i + 6) - 0.5) * 0.3 + high * 4));
        this.m.compose(v1.set(Math.cos(a) * r, 0.03 + high, Math.sin(a) * r * 0.85), this.q, v2.setScalar(here > 0.01 ? 0.27 + rand(i + 8) * 0.08 : 0.0001));
        this.fallen.setMatrixAt(i, this.m);
      }
    this.fallen.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 26; i++) {
      const col = i % 7, row = Math.floor(i / 7);
      const sway = wind(i * 0.7) * 0.05;
      this.q.setFromEuler(new THREE.Euler(0.9 + sway + rand(i) * 0.8, rand(i + 2) * 6.3, sway * 2 + rand(i + 4)));
      this.m.compose(v1.set(-2.6 + col * 0.38 + rand(i) * 0.3 + sway, 5.1 + row * 0.4 + rand(i + 6) * 0.3, 2.2 + rand(i + 8) * 0.8), this.q, v2.setScalar(0.42 + rand(i + 3) * 0.25));
      this.gobo.setMatrixAt(i, this.m);
    }
    this.gobo.instanceMatrix.needsUpdate = true;

    for (const [mesh, state] of [[this.drops, this.dropState], [this.pollen, this.pollenState]] as const) {
      if (!mesh.visible) continue;
      state.forEach((d, i) => {
        const s = d.life <= 0 ? 0.0001 : mesh === this.drops ? 1 : Math.min(1, d.life * 2);
        this.m.compose(d.p, this.q.identity(), mesh === this.drops ? v2.set(s * 0.7, s * 1.5, s * 0.7) : v2.setScalar(s));
        mesh.setMatrixAt(i, this.m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }

    for (const made of this.decor.values()) for (const d of made) d.move?.(this.time, this.calm);
    for (const g of this.gifts.values()) g.move?.(this.time, this.calm);

    const asleep = this.input.mood === 'sleepy' && this.peek <= 0;
    this.face.draw({ mood: this.input.mood, blink: asleep ? 1 : this.blink > 0.05 && this.blink < 0.95 ? 1 : 0, lookX: this.look.x, lookY: this.look.y, say: this.loud });
    this.pot.updateMatrixWorld();
  }

  /** Move back as the plant grows, keeping it below the title and above the panel. */
  private fit(ease: number) {
    const tall = 0.42 + 1.0 * (1 - Math.exp(-this.total / 16));
    let high = SOIL_Y + tall + 0.3, wide = 1.12;
    for (const l of this.limbs.values()) {
      const long = l.leaves > 0.02 ? 0.36 + 0.92 * (1 - Math.exp(-l.leaves / 9)) : 0.2;
      high = Math.max(high, SOIL_Y + tall * 0.9 + long * 0.86 + 0.3);
      wide = Math.max(wide, long * 0.75 + 0.42);
    }
    // An open flower stands well above the branch it grows from.
    for (const f of this.flowers.values()) high = Math.max(high, f.group.position.y + 0.85 * f.group.scale.x);
    const aspect = this.camera.aspect;
    const low = aspect > 1 && this.canvas.clientWidth >= 600 ? 0.09 : 0.11;
    // The plant fills what is left under the title, which stays the same size on a short screen.
    const above = (this.input.heading ?? 165) / (this.canvas.clientHeight || 560);
    const room = clamp(1 - low - above - 0.015, 0.28, 0.68);
    const span = Math.max((high + 0.12) / room, (wide * 2) / 0.96 / aspect);
    const d = span / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    const y = span * 0.5 - 0.12 - span * low;
    this.view.d = lerp(this.view.d, d, ease);
    this.view.y = lerp(this.view.y, y, ease);
    const drift = this.look.x * 0.12;
    this.camera.position.set(drift, this.view.y + this.view.d * 0.17, this.view.d);
    this.camera.lookAt(0, this.view.y, 0);
    this.camera.updateMatrixWorld();
  }

  private resize(draw = true) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fit(1);
    if (draw) this.renderer.render(this.scene, this.camera);
    this.wake();
  }
}

const easeOut = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 2;

/** A cotton thread wound round the branch, with two loose ends. */
function makeThread() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const thread = new THREE.Group();
  const loop = new THREE.TorusGeometry(0.0255, 0.0075, 7, 20).rotateX(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(loop, material);
    m.position.y = (i - 2.5) * 0.0115;
    m.rotation.z = (rand(i) - 0.5) * 0.3;
    m.castShadow = true;
    thread.add(m);
  }
  const strands = new THREE.Group();
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.004, 0.01, 0.028), new THREE.Vector3(s * 0.03, -0.03, 0.05),
      new THREE.Vector3(s * 0.038, -0.1, 0.045), new THREE.Vector3(s * 0.05, -0.17 - (s > 0 ? 0.03 : 0), 0.04),
    ]);
    const m = new THREE.Mesh(new THREE.TubeGeometry(c, 14, 0.0065, 6), material);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.05, 8), material);
    tuft.position.copy(c.getPoint(1));
    tuft.position.y -= 0.015;
    m.castShadow = tuft.castShadow = true;
    strands.add(m, tuft);
  }
  thread.add(strands);
  return { thread, strands, material };
}
