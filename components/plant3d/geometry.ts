import * as THREE from 'three';

type V = THREE.Vector3;

function grid(nu: number, nv: number, at: (u: number, v: number, out: V) => void, extra?: (u: number, v: number, out: V) => void) {
  const p = new Float32Array((nu + 1) * (nv + 1) * 3);
  const q = extra ? new Float32Array(p.length) : null;
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const idx: number[] = [];
  const t = new THREE.Vector3();
  let i = 0;
  for (let b = 0; b <= nv; b++)
    for (let a = 0; a <= nu; a++, i++) {
      const u = a / nu, v = b / nv;
      at(u, v, t);
      t.toArray(p, i * 3);
      if (q) {
        extra!(u, v, t);
        t.toArray(q, i * 3);
      }
      uv[i * 2] = u;
      uv[i * 2 + 1] = v;
      if (a < nu && b < nv) {
        const c = i + nu + 1;
        idx.push(i, i + 1, c, i + 1, c + 1, c);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (q) {
    g.setAttribute('position', new THREE.BufferAttribute(q, 3));
    g.computeVertexNormals();
    g.setAttribute('aShut', g.getAttribute('position'));
    g.setAttribute('aShutNormal', g.getAttribute('normal'));
    g.deleteAttribute('normal');
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

/** One unit long down +Z, facing +Y, on its own short stalk. */
export function leafGeometry() {
  const stalk = 0.13;
  return grid(12, 26, (u, v, o) => {
    const s = u * 2 - 1;
    const b = Math.max(0, (v - stalk) / (1 - stalk));
    const blade = 0.27 * Math.sin(Math.PI * b ** 0.72) ** 0.82 * (1 - 0.25 * b);
    const tooth = 1 + 0.035 * Math.abs(Math.sin(b * 38)) * Math.abs(s);
    const w = Math.max(0.011 * (1 - b), blade * tooth);
    const fold = Math.abs(s) * w * 0.34;
    const wave = Math.sin(b * 11 + s * 1.4) * 0.018 * Math.abs(s) * Math.min(1, blade * 5);
    // Quilted between the side veins, like hibiscus.
    const quilt = Math.sin((b - Math.abs(s) * 0.2) * Math.PI * 18) * 0.0045 * (1 - Math.abs(s)) * (blade > 0.03 ? 1 : 0);
    o.set(s * w, fold + wave + quilt + 0.1 * Math.sin(b * 2.5) - 0.2 * b * b, v);
  });
}

/** `position` is the open petal and `aShut` the same petal rolled into a bud. Axis is +Y. */
export function petalGeometry() {
  return grid(
    14,
    16,
    (u, v, o) => {
      const s = u * 2 - 1;
      const w = 0.075 + 0.47 * Math.sin(Math.min(1, v * 1.08) * Math.PI * 0.56) ** 1.3;
      const cap = 1 - Math.max(0, v - 0.6) * 0.75 * s * s;
      // A trumpet that flares and rolls back at the lip.
      const lift = 0.44 * Math.sin(v * 1.95) - 0.15 * v ** 3;
      const out = 0.04 + v * cap * (0.5 + 0.42 * v);
      const ruffle = v ** 2.6 * (0.055 * Math.sin(s * 8 + 0.7) + 0.03 * Math.sin(s * 15 + 2));
      const cup = s * s * w * 0.17;
      // The slant tucks each petal under its neighbour.
      o.set(s * w * (1 - 0.1 * v), lift + ruffle + cup + s * 0.11 * v, out);
    },
    (u, v, o) => {
      const s = u * 2 - 1;
      const r = 0.03 + 0.17 * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.9)) ** 0.75 * (1 - 0.35 * v);
      const a = s * 1.0 + v * 1.7;
      o.set(Math.sin(a) * (r + s * 0.012), v * 0.92, Math.cos(a) * (r + s * 0.012));
    },
  );
}

export function sepalGeometry() {
  return grid(6, 8, (u, v, o) => {
    const s = u * 2 - 1;
    const a = s * 0.62 * (1 - v) ** 0.7;
    const r = 0.06 + 0.13 * Math.sin(v * 2.1);
    o.set(Math.sin(a) * r, -0.03 + v * 0.34, Math.cos(a) * r);
  });
}

/** A stem that can be re-bent every frame without allocating. */
export class Stem {
  readonly geometry = new THREE.BufferGeometry();
  private readonly pos: Float32Array;
  private readonly nor: Float32Array;
  private readonly col: Float32Array;
  private readonly t = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  constructor(private readonly rings: number, private readonly sides: number) {
    const count = (rings + 1) * (sides + 1);
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const idx: number[] = [];
    for (let i = 0; i <= rings; i++)
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        uv[k * 2] = j / sides;
        uv[k * 2 + 1] = i / rings;
        if (i < rings && j < sides) idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
      }
    this.geometry.setIndex(idx);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (const [name, a] of [['position', this.pos], ['normal', this.nor], ['color', this.col]] as const)
      this.geometry.setAttribute(name, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
  }
  bend(curve: Bend, radius: (t: number) => number, colour: (t: number, out: THREE.Color) => void) {
    const { t, n, b, p } = this;
    const c = new THREE.Color();
    for (let i = 0; i <= this.rings; i++) {
      const u = i / this.rings;
      curve.at(u, p);
      curve.along(u, t);
      if (i === 0) n.set(1, 0, 0);
      n.addScaledVector(t, -n.dot(t)).normalize();
      b.crossVectors(t, n);
      const knobble = 1 + 0.07 * Math.sin(u * 40) * Math.exp(-u * 1.5);
      const r = radius(u) * knobble;
      colour(u, c);
      for (let j = 0; j <= this.sides; j++) {
        const a = (j / this.sides) * Math.PI * 2;
        const k = (i * (this.sides + 1) + j) * 3;
        const cx = Math.cos(a), sx = Math.sin(a);
        for (let x = 0; x < 3; x++) {
          const d = n.getComponent(x) * cx + b.getComponent(x) * sx;
          this.nor[k + x] = d;
          this.pos[k + x] = p.getComponent(x) + d * r;
        }
        this.col[k] = c.r;
        this.col[k + 1] = c.g;
        this.col[k + 2] = c.b;
      }
    }
    for (const name of ['position', 'normal', 'color']) this.geometry.getAttribute(name).needsUpdate = true;
  }
}

/** A quadratic curve whose points can be moved in place. */
export class Bend {
  readonly a = new THREE.Vector3();
  readonly c = new THREE.Vector3();
  readonly b = new THREE.Vector3();
  at(t: number, out: V) {
    const s = 1 - t;
    return out.set(0, 0, 0).addScaledVector(this.a, s * s).addScaledVector(this.c, 2 * s * t).addScaledVector(this.b, t * t);
  }
  along(t: number, out: V) {
    const s = 1 - t;
    return out.set(0, 0, 0).addScaledVector(this.a, -s).addScaledVector(this.c, s - t).addScaledVector(this.b, t).normalize();
  }
}
