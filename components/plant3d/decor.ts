import * as THREE from 'three';

/** What a streak earns, placed around the pot. Ids match REWARDS in lib/streak.ts. */
export interface Decor {
  object: THREE.Object3D;
  /** Follows the pot when it is turned. */
  onPot: boolean;
  move?: (time: number, calm: boolean) => void;
}

function glow() {
  const el = document.createElement('canvas');
  el.width = el.height = 64;
  const c = el.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,214,120,.95)');
  g.addColorStop(0.3, 'rgba(255,170,60,.4)');
  g.addColorStop(1, 'rgba(255,140,30,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A clay lamp: a pinched bowl, oil, a wick and a small flame. */
export function lamp(x: number, z: number, size: number, turn: number): Decor {
  const g = new THREE.Group();
  const clay = new THREE.MeshStandardMaterial({ color: '#c2562f', roughness: 0.8, side: THREE.DoubleSide });
  const shape = [[0.001, 0.012], [0.07, 0.014], [0.125, 0.05], [0.15, 0.1], [0.138, 0.103], [0.11, 0.06], [0.06, 0.032], [0.001, 0.03]];
  const bowl = new THREE.LatheGeometry(shape.map(([a, b]) => new THREE.Vector2(a, b)), 36);
  const p = bowl.getAttribute('position');
  // Pull one side out into the lip that holds the wick.
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = Math.hypot(px, pz);
    if (r < 0.03) continue;
    const pull = Math.max(0, pz / r) ** 6 * (py / 0.1);
    p.setZ(i, pz + pull * 0.075);
    p.setX(i, px * (1 - pull * 0.35));
  }
  bowl.computeVertexNormals();
  const body = new THREE.Mesh(bowl, clay);
  const oil = new THREE.Mesh(new THREE.CircleGeometry(0.118, 28), new THREE.MeshStandardMaterial({ color: '#8a5a12', roughness: 0.12 }));
  oil.rotation.x = -Math.PI / 2;
  oil.position.y = 0.072;
  const flame = new THREE.Mesh(
    new THREE.LatheGeometry([[0.001, 0], [0.02, 0.022], [0.024, 0.045], [0.014, 0.085], [0.001, 0.13]].map(([a, b]) => new THREE.Vector2(a, b)), 14),
    new THREE.MeshBasicMaterial({ color: '#ffd873', toneMapped: false }),
  );
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshBasicMaterial({ map: glow(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  body.castShadow = body.receiveShadow = true;
  const tip = new THREE.Group();
  tip.position.set(0, 0.098, 0.19);
  halo.position.y = 0.05;
  halo.rotation.y = -turn;
  tip.add(flame, halo);
  g.add(body, oil, tip);
  g.position.set(x, 0, z);
  g.rotation.y = turn;
  g.scale.setScalar(size);
  const seed = x * 7 + z * 3;
  return {
    object: g,
    onPot: false,
    move: (t, calm) => {
      const f = calm ? 0 : Math.sin(t * 9 + seed) * 0.5 + Math.sin(t * 23 + seed * 2) * 0.3;
      flame.scale.set(1 - f * 0.08, 1 + f * 0.16, 1 - f * 0.08);
      flame.rotation.z = f * 0.09;
      halo.scale.setScalar(1 + f * 0.08);
    },
  };
}

function butterfly(): Decor {
  const g = new THREE.Group();
  const wing = new THREE.Shape();
  wing.moveTo(0, 0.02);
  wing.bezierCurveTo(0.05, 0.13, 0.17, 0.17, 0.19, 0.1);
  wing.bezierCurveTo(0.2, 0.04, 0.12, 0.01, 0.09, 0);
  wing.bezierCurveTo(0.15, -0.02, 0.15, -0.11, 0.09, -0.12);
  wing.bezierCurveTo(0.04, -0.12, 0.01, -0.06, 0, -0.02);
  const geo = new THREE.ShapeGeometry(wing, 10);
  const edge = new THREE.MeshStandardMaterial({ color: '#3a1a10', roughness: 0.8, side: THREE.DoubleSide });
  const fill = new THREE.MeshStandardMaterial({ color: '#ff9d1f', emissive: '#7a3300', emissiveIntensity: 0.35, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const wings = [1, -1].map((s) => {
    const side = new THREE.Group();
    const outer = new THREE.Mesh(geo, edge);
    const inner = new THREE.Mesh(geo, fill);
    inner.scale.setScalar(0.8);
    inner.position.set(0.008, 0.002, 0.002);
    const back = inner.clone();
    back.position.z = -0.002;
    outer.castShadow = true;
    side.add(outer, inner, back);
    side.scale.x = s;
    g.add(side);
    return side;
  });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.13, 4, 8), edge);
  g.add(body);
  g.scale.setScalar(1.15);
  return {
    object: g,
    onPot: false,
    move: (t, calm) => {
      // Mostly gliding, with quick beats; it rests in view when motion is reduced.
      const beat = calm ? 0.55 : 0.25 + 0.95 * Math.abs(Math.sin(t * 7 + Math.sin(t * 0.9) * 3));
      wings[0]!.rotation.y = -beat;
      wings[1]!.rotation.y = beat;
      const a = calm ? 0.9 : t * 0.34;
      g.position.set(Math.cos(a) * 0.95, 1.5 + Math.sin(a * 2.3) * 0.26, 0.62 + Math.sin(a) * 0.38);
      g.rotation.set(-0.55, Math.sin(a) * 0.7, Math.cos(a * 1.7) * 0.3);
    },
  };
}

function garland(): Decor {
  const n = 46;
  const blossom = new THREE.IcosahedronGeometry(0.052, 1);
  const p = blossom.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 0.86 + 0.28 * Math.abs(Math.sin(p.getX(i) * 190 + p.getY(i) * 130 + p.getZ(i) * 170));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.86, p.getZ(i) * k);
  }
  blossom.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(blossom, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const sag = Math.abs(Math.sin(a * 4)) * 0.05;
    q.setFromEuler(new THREE.Euler(i * 1.7, i * 2.3, i));
    m.compose(new THREE.Vector3(Math.sin(a) * 0.63, 0.735 - sag, Math.cos(a) * 0.63), q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.9 + ((i * 37) % 10) / 45));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(i % 4 === 3 ? '#fff3d0' : i % 2 ? '#ff8a00' : '#ffc21f'));
  }
  mesh.castShadow = mesh.receiveShadow = true;
  return { object: mesh, onPot: true };
}

export const DECOR: Record<string, () => Decor[]> = {
  lamp: () => [lamp(0.86, 0.72, 1, -0.35)],
  lamps: () => [lamp(-0.86, 0.72, 1, 0.35), lamp(-0.45, 1, 0.8, 0.15), lamp(0, 1.1, 0.8, 0), lamp(0.45, 1, 0.8, -0.15)],
  butterfly: () => [butterfly()],
  garland: () => [garland()],
};
