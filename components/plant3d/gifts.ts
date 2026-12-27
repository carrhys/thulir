import * as THREE from 'three';
import type { Gesture } from '@/lib/gestures';
import { mangoGeometry } from './charms';
import { lamp } from './decor';

/** Something a person left beside the pot: a lamp for thank you, a closed bud for sorry, or a small gift. */
export interface Gift {
  id: string;
  kind: Gesture;
}
export interface GiftObject {
  object: THREE.Object3D;
  move?: (time: number, calm: boolean) => void;
}

const lathe = (shape: number[][], material: THREE.Material, round = 40) =>
  new THREE.Mesh(new THREE.LatheGeometry(shape.map(([x, y]) => new THREE.Vector2(x, y)), round), material);

/** A piece of banana leaf to set things on. */
function leafPlate(size: number) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(size, 28), new THREE.MeshStandardMaterial({ color: '#4f9a3c', roughness: 0.55, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.scale.y = 0.72;
  m.position.y = 0.008;
  return m;
}

function coffee(): GiftObject {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: '#e0ac4c', metalness: 0.88, roughness: 0.26, side: THREE.DoubleSide, envMapIntensity: 1.7 });
  const saucer = lathe([[0.001, 0.01], [0.12, 0.01], [0.145, 0.03], [0.152, 0.11], [0.172, 0.116], [0.172, 0.122], [0.146, 0.116], [0.138, 0.034], [0.001, 0.018]], brass);
  const cup = lathe([[0.001, 0.022], [0.078, 0.022], [0.084, 0.04], [0.096, 0.235], [0.118, 0.25], [0.118, 0.256], [0.09, 0.246], [0.079, 0.05], [0.001, 0.034]], brass);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.093, 28, 10, 0, 7, 0, 1.2), new THREE.MeshStandardMaterial({ color: '#c99a6b', roughness: 0.85 }));
  top.scale.y = 0.28;
  top.position.y = 0.222;
  // Froth, as if it had just been poured from a height.
  const froth = new THREE.InstancedMesh(new THREE.SphereGeometry(0.013, 8, 6), new THREE.MeshStandardMaterial({ color: '#f0dcbf', roughness: 0.6 }), 26);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 0.078 * Math.sqrt((i + 0.5) / 26);
    froth.setMatrixAt(i, m.makeScale(0.6 + ((i * 7) % 5) / 6, 0.6, 0.6 + ((i * 7) % 5) / 6).setPosition(Math.cos(a) * r, 0.247 - r * 0.12, Math.sin(a) * r));
  }
  const steam = [0, 1, 2].map((i) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.2, 1, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    s.position.x = (i - 1) * 0.045;
    g.add(s);
    return s;
  });
  g.add(saucer, cup, top, froth);
  return {
    object: g,
    move: (t, calm) =>
      steam.forEach((s, i) => {
        const k = calm ? 0.4 : (t * 0.28 + i / 3) % 1;
        s.position.y = 0.32 + k * 0.2;
        s.scale.set(1 + k, 0.7 + k * 0.6, 1);
        s.rotation.z = Math.sin(t * 1.3 + i * 2) * 0.16;
        (s.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI) * 0.3;
      }),
  };
}

function jasmine(): GiftObject {
  const g = new THREE.Group();
  const n = 74;
  const bud = new THREE.InstancedMesh(new THREE.SphereGeometry(0.021, 9, 7).scale(1, 1.5, 1), new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.6 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    // Strung flowers, coiled the way they are sold.
    const a = i * 0.36, r = 0.05 + 0.0021 * i;
    q.setFromEuler(new THREE.Euler(1.2 * Math.cos(i * 2.1), a, 1.2 * Math.sin(i * 2.1)));
    bud.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(a) * r, 0.035 + ((i * 5) % 3) * 0.012, Math.sin(a) * r), q, new THREE.Vector3(1, 1, 1)));
  }
  g.add(leafPlate(0.27), bud);
  return { object: g };
}

function mango(): GiftObject {
  const g = new THREE.Group();
  const fruit = new THREE.Mesh(mangoGeometry(), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 }));
  fruit.scale.setScalar(0.14);
  fruit.rotation.set(0.2, 0.5, 1.25);
  fruit.position.set(-0.14, 0.17, 0);
  g.add(leafPlate(0.25), fruit);
  return { object: g };
}

function laddu(): GiftObject {
  const g = new THREE.Group();
  const ball = new THREE.IcosahedronGeometry(0.085, 4);
  const p = ball.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.055 * Math.sin(x * 130) * Math.sin(y * 130 + 1) * Math.sin(z * 130 + 2);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  ball.computeVertexNormals();
  const skin = new THREE.MeshStandardMaterial({ color: '#f2a024', roughness: 0.62 });
  for (const [x, y, z] of [[-0.09, 0.085, 0.04], [0.09, 0.085, 0.05], [0, 0.085, -0.1], [0, 0.215, 0]] as const) {
    const one = new THREE.Mesh(ball, skin);
    one.position.set(x, y, z);
    one.rotation.set(x * 20, y * 9, z * 20);
    g.add(one);
  }
  g.add(leafPlate(0.25));
  return { object: g };
}

function sorry(): GiftObject {
  const g = new THREE.Group();
  const clay = new THREE.MeshStandardMaterial({ color: '#b5532f', roughness: 0.8, side: THREE.DoubleSide });
  const green = new THREE.MeshStandardMaterial({ color: '#4f8a3a', roughness: 0.65 });
  const cup = lathe([[0.001, 0.01], [0.07, 0.01], [0.1, 0.12], [0.112, 0.125], [0.105, 0.135], [0.09, 0.125], [0.001, 0.11]], clay);
  const head = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.24, 8).translate(0, 0.12, 0), green);
  const bud = lathe([[0.001, 0], [0.04, 0.02], [0.056, 0.065], [0.042, 0.125], [0.018, 0.17], [0.001, 0.185]], new THREE.MeshStandardMaterial({ color: '#e87ba3', roughness: 0.55 }), 24);
  const sepals = lathe([[0.012, -0.012], [0.046, 0.016], [0.059, 0.062], [0.05, 0.075]], new THREE.MeshStandardMaterial({ color: '#4f8a3a', roughness: 0.65, side: THREE.DoubleSide }), 5);
  bud.position.y = sepals.position.y = 0.235;
  const dew = new THREE.Mesh(new THREE.SphereGeometry(0.019, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#d8f1ff', roughness: 0.03, transparent: true, opacity: 0.85, envMapIntensity: 2.4 }));
  dew.position.set(0.018, 0.33, 0.052);
  head.add(stem, bud, sepals, dew);
  head.position.y = 0.11;
  g.add(cup, head);
  return { object: g, move: (t, calm) => head.rotation.set(0.16, 0, 0.2 + (calm ? 0 : Math.sin(t * 0.9) * 0.05)) };
}

const MAKE: Record<Gesture, () => GiftObject> = { thanks: () => lamp(0, 0, 1.05, 0.2), sorry, coffee, jasmine, mango, laddu };
export function makeGift(kind: Gesture): GiftObject {
  const made = MAKE[kind]();
  made.object.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material).transparent) o.castShadow = o.receiveShadow = true;
  });
  return made;
}
