import * as THREE from 'three';
import type { Light } from '@/lib/clock';
import type { Place } from '@/lib/places';
import * as tex from './textures';

/** The room around the pot, and what the pot is made of. The plant itself never changes. */
export interface Room {
  group: THREE.Group;
  /** Whatever fills the background. Its colour follows the hour and the plant. */
  back: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  walls: Record<Light, string>;
  /** Light thrown back up from the floor. */
  bounce: string;
  kolam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** Whether the kolam is part of the place, or appears only as a reward. */
  drawn: boolean;
  paint: THREE.MeshStandardMaterial;
  rim: { shape: [number, number][]; color: string; roughness: number };
  /** Leaves outside, or a blind: whose shadow falls into the room. */
  leafShade: boolean;
  dispose: () => void;
}
type Lime = ReturnType<typeof tex.plaster>;

const HEAVY: [number, number][] = [[0.545, 0.72], [0.6, 0.725], [0.625, 0.745], [0.628, 0.83], [0.612, 0.857], [0.585, 0.862], [0.56, 0.85], [0.545, 0.8], [0.53, 0.6]];
const THIN: [number, number][] = [[0.546, 0.7], [0.556, 0.735], [0.566, 0.79], [0.571, 0.845], [0.562, 0.861], [0.548, 0.861], [0.538, 0.845], [0.532, 0.78], [0.52, 0.6]];

const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
};
const plain = (color: string, roughness = 0.7, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
const flat = (w: number, d: number, m: THREE.Material, z: number) => {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  o.rotation.x = -Math.PI / 2;
  o.position.z = z;
  o.receiveShadow = true;
  return o;
};

function kolam(size: number) {
  const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(
    new THREE.PlaneGeometry(size, size), plain('#ffffff', 1, { map: tex.kolam(), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.006;
  m.receiveShadow = true;
  return m;
}

function home(lime: Lime) {
  const group = new THREE.Group();
  const back = new THREE.MeshStandardMaterial({ ...lime, roughness: 0.94, normalScale: new THREE.Vector2(0.55, 0.55) });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), back);
  wall.position.set(0, 6, -1.75);
  wall.receiveShadow = true;
  const floor = flat(18, 12, plain('#a8321f', 0.62, { ...tex.oxide(), envMapIntensity: 0.55 }), 4.25);
  const band = box(18, 0.3, 0.05, plain('#8e2a1b', 0.75, { normalMap: lime.normalMap, normalScale: new THREE.Vector2(0.4, 0.4) }), 0, 0.15, -1.73);
  const chalk = box(18, 0.035, 0.056, plain('#f7efe0', 0.9), 0, 0.317, -1.73);
  band.castShadow = chalk.castShadow = false;
  const art = kolam(4.3);
  art.position.y = 0.002;
  group.add(wall, floor, band, chalk, art);
  return {
    group, back, kolam: art, drawn: true, leafShade: true, bounce: '#b0553c',
    walls: { morning: '#9ad9c2', day: '#86d3bf', evening: '#eda775', night: '#4a5c96' },
    paint: plain('#ffffff', 0.86, { map: tex.potPaint(), normalMap: lime.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) }),
    rim: { shape: HEAVY, color: '#ab3a26', roughness: 0.72 },
  };
}

function sill() {
  const group = new THREE.Group();
  const back = new THREE.MeshBasicMaterial({ map: tex.outside() });
  const view = new THREE.Mesh(new THREE.PlaneGeometry(13, 9.75), back);
  view.position.set(0, 3.3, -4);
  const oak = plain('#c99a66', 0.55, { ...tex.wood(), envMapIntensity: 0.6, normalScale: new THREE.Vector2(0.4, 0.4) });
  const board = flat(18, 12, oak, 4.3);
  const white = plain('#f3efe6', 0.55);
  const frame = [
    box(18, 0.16, 0.2, white, 0, 0.08, -1.68), box(18, 0.09, 0.12, white, 0, 3.3, -1.72),
    ...[-3.6, -1.24, 1.24, 3.6].map((x) => box(0.09, 7, 0.14, white, x, 3.5, -1.72)),
  ];
  // A sheer curtain, gathered to one side.
  const cloth = new THREE.PlaneGeometry(0.95, 7, 60, 1);
  const p = cloth.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 34) * 0.055 + Math.sin(p.getX(i) * 13) * 0.03);
  cloth.computeVertexNormals();
  const curtain = new THREE.Mesh(cloth, plain('#fffaf0', 0.95, { side: THREE.DoubleSide, transparent: true, opacity: 0.86 }));
  curtain.position.set(-1.62, 3.52, -1.42);
  curtain.receiveShadow = true;
  group.add(view, board, ...frame, curtain, succulent(1.22, -0.62));
  const art = kolam(2.6);
  group.add(art);
  return {
    group, back, kolam: art, drawn: false, leafShade: true, bounce: '#c79a6a',
    walls: { morning: '#c4e6ea', day: '#a9dcf2', evening: '#f6b489', night: '#3a4a80' },
    paint: plain('#ffffff', 0.42, { map: tex.dippedPot('#f5eee0', '#7fa98f', '#8a6b4c'), envMapIntensity: 0.9 }),
    rim: { shape: THIN, color: '#f2eadb', roughness: 0.42 },
  };
}

/** A small neighbour in a pinch pot. */
function succulent(x: number, z: number) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.26, 32), plain('#d98f6c', 0.7));
  pot.position.y = 0.13;
  const leaf = new THREE.SphereGeometry(0.07, 10, 8).scale(0.62, 0.42, 1.5).translate(0, 0, 0.09);
  const n = 22;
  const leaves = new THREE.InstancedMesh(leaf, plain('#8dbb9b', 0.6), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const out = i / n;
    q.setFromEuler(new THREE.Euler(-1.35 + out * 1.15, i * 2.39996, 0, 'YXZ'));
    m.compose(new THREE.Vector3(0, 0.3 + (1 - out) * 0.05, 0), q, new THREE.Vector3().setScalar(0.62 + out * 0.6));
    leaves.setMatrixAt(i, m);
    leaves.setColorAt(i, c.set('#a9d0b0').lerp(new THREE.Color('#6f9f86'), out));
  }
  pot.castShadow = pot.receiveShadow = leaves.castShadow = leaves.receiveShadow = true;
  g.add(pot, leaves);
  g.position.set(x, 0, z);
  return g;
}

function desk(lime: Lime) {
  const group = new THREE.Group();
  const back = new THREE.MeshStandardMaterial({ ...lime, roughness: 0.96, normalScale: new THREE.Vector2(0.16, 0.16) });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), back);
  wall.position.set(0, 6, -1.75);
  wall.receiveShadow = true;
  const top = flat(18, 12, plain('#8a5a3a', 0.5, { ...tex.wood(), envMapIntensity: 0.55, normalScale: new THREE.Vector2(0.35, 0.35) }), 4.25);
  const mat = box(3.1, 0.012, 2.2, plain('#3c4a63', 0.95), 0, 0.0, 0.42);
  mat.castShadow = false;

  const metal = plain('#b9bec8', 0.38, { metalness: 0.7 });
  const laptop = new THREE.Group();
  laptop.add(box(1.5, 0.045, 1, metal, 0, 0.022, 0.5), box(1.24, 0.008, 0.5, plain('#2a2e38', 0.8), 0, 0.047, 0.38));
  const lid = new THREE.Group();
  lid.add(box(1.5, 0.98, 0.035, metal, 0, 0.49, 0));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.89), new THREE.MeshBasicMaterial({ map: tex.laptopScreen() }));
  screen.position.set(0, 0.5, 0.019);
  lid.add(screen);
  lid.rotation.x = -0.24;
  lid.position.y = 0.04;
  laptop.add(lid);
  laptop.position.set(-1.3, 0, -1.2);
  laptop.rotation.y = 0.32;

  const mug = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.155, 0.36, 32, 1, true), plain('#e7694f', 0.5, { side: THREE.DoubleSide }));
  cup.position.y = 0.18;
  cup.castShadow = cup.receiveShadow = true;
  mug.add(cup);
  for (const [i, c] of (['#ffd23f', '#2f6f8f', '#f3efe6', '#1f7a4d'] as const).entries()) {
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), plain(c, 0.5));
    pen.position.set(Math.cos(i * 1.7) * 0.07, 0.38, Math.sin(i * 1.7) * 0.07);
    pen.rotation.set(Math.sin(i * 1.7) * 0.2, 0, -Math.cos(i * 1.7) * 0.24);
    pen.castShadow = true;
    mug.add(pen);
  }
  mug.position.set(1.3, 0.17, -0.78);
  const books = new THREE.Group();
  books.add(box(0.92, 0.09, 0.66, plain('#f0b43c', 0.8), 0, 0.045, 0), box(0.84, 0.08, 0.6, plain('#2f6f6b', 0.8), 0.02, 0.13, 0.01));
  books.children[1]!.rotation.y = 0.12;
  books.position.set(1.34, 0, -0.78);
  books.rotation.y = -0.16;

  // The blind on the window behind you: never in view, but its stripes cross the wall.
  const shade = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const blind = new THREE.Group();
  for (let i = 0; i < 9; i++) blind.add(box(2.1, 0.11, 0.02, shade, 0, i * 0.24 - 1, 0));
  blind.position.set(-1.7, 5.5, 2.5);
  blind.lookAt(0.6, 2, -1);
  const art = kolam(2.6);
  art.position.y = 0.012;
  group.add(wall, top, mat, laptop, books, mug, blind, art);
  return {
    group, back, kolam: art, drawn: false, leafShade: false, bounce: '#8a6248',
    walls: { morning: '#c3d3da', day: '#b3cbd8', evening: '#e6b08c', night: '#424d74' },
    paint: plain('#ffffff', 0.9, { map: tex.dippedPot('#e6e3dc', '#e3a52f', '#6f6c68'), normalMap: lime.normalMap, normalScale: new THREE.Vector2(0.22, 0.22) }),
    rim: { shape: THIN, color: '#dedad2', roughness: 0.88 },
  };
}

export function makeRoom(place: Place, lime: Lime): Room {
  const made = place === 'sill' ? sill() : place === 'desk' ? desk(lime) : home(lime);
  const shared = new Set<unknown>(Object.values(lime));
  const clear = (m: THREE.Material) => {
    for (const v of Object.values(m)) if (v instanceof THREE.Texture && !shared.has(v)) v.dispose();
    m.dispose();
  };
  return {
    ...made,
    dispose: () => {
      made.group.removeFromParent();
      made.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        [o.material].flat().forEach(clear);
      });
      clear(made.paint);
    },
  };
}
