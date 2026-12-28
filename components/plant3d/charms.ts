import * as THREE from 'three';

/** A mango on the branch of the person who told a story, or a folded letter on the branch of the person who shared one. */
export interface Charm {
  id: string;
  memberId: string;
  kind: 'voice' | 'letter';
}

/** A small Indian mango: fat at the shoulder, with a beak to one side, blushing where the sun reaches. */
export function mangoGeometry() {
  const g = new THREE.SphereGeometry(1, 28, 22);
  const p = g.getAttribute('position');
  const colour = new Float32Array(p.count * 3);
  const c = new THREE.Color(), blush = new THREE.Color('#e2512c'), gold = new THREE.Color('#f8b62c'), green = new THREE.Color('#a9b53c');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const down = (1 - y) / 2;
    const wide = 0.86 - 0.2 * down * down;
    p.setXYZ(i, x * wide + 0.24 * down * down * (1 - 0.3 * Math.abs(x)), y * 1.12, z * wide * 0.86);
    c.copy(gold).lerp(green, Math.max(0, down - 0.72) * 1.6).lerp(blush, THREE.MathUtils.smoothstep(y * 0.75 - x * 0.55 + z * 0.15, 0.1, 1.05) * 0.85);
    c.toArray(colour, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  g.computeVertexNormals();
  // Hangs from its own top.
  return g.translate(0, -1.1, 0);
}

/** A sheet folded in three, a little open, as letters are after years in a drawer. */
export function letterGeometry() {
  const w = 0.19, h = 0.088, out = 0.034;
  // The profile zigzags as it goes down; each fold is its own flat face.
  const at: [number, number][] = [[0, 0], [-h, out], [-2 * h, 0.004], [-3 * h, out * 0.9]];
  const p: number[] = [], uv: number[] = [];
  for (let i = 0; i < 3; i++) {
    const [y0, z0] = at[i]!, [y1, z1] = at[i + 1]!;
    const a = [-w / 2, y0, z0], b = [w / 2, y0, z0], c = [w / 2, y1, z1], d = [-w / 2, y1, z1];
    p.push(...a, ...d, ...b, ...b, ...d, ...c);
    const t = 1 - i / 3, u = 1 - (i + 1) / 3;
    uv.push(0, t, 0, u, 1, t, 1, t, 0, u, 1, u);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Aged paper with lines of writing too small to read. */
function writingTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 192;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f6e7c4';
  x.fillRect(0, 0, 128, 192);
  x.strokeStyle = '#2c3f7d';
  x.lineWidth = 2.6;
  x.lineCap = 'round';
  for (let row = 0; row < 11; row++) {
    const y = 18 + row * 15.5, end = row === 0 ? 66 : row > 8 ? 78 : 108 + ((row * 37) % 11);
    for (let at = row === 0 ? 14 : 12; at < end; at += 13 + ((at * row) % 7)) {
      x.beginPath();
      x.moveTo(at, y);
      x.quadraticCurveTo(at + 3, y - 6, at + 5, y);
      x.quadraticCurveTo(at + 7, y + 4, at + 9, y - 1);
      x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Every mango shares these shapes, and so does every letter. */
export class CharmMaker {
  private readonly mango = mangoGeometry();
  private readonly stalk = new THREE.CylinderGeometry(0.006, 0.009, 1, 7).translate(0, -0.5, 0);
  private readonly calyx = new THREE.ConeGeometry(0.03, 0.028, 7);
  private readonly skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, envMapIntensity: 0.9 });
  private readonly wood = new THREE.MeshStandardMaterial({ color: '#6d5a34', roughness: 0.8 });

  private readonly letter = letterGeometry();
  private readonly thread = new THREE.TorusGeometry(0.017, 0.0045, 7, 16);
  private paper: THREE.MeshStandardMaterial | null = null;
  private readonly red = new THREE.MeshStandardMaterial({ color: '#c4262e', roughness: 0.75 });

  /** `hang` is the part that swings and always points down. */
  make(kind: Charm['kind'] = 'voice'): { group: THREE.Group; hang: THREE.Group } {
    const group = new THREE.Group(), hang = new THREE.Group();
    group.add(hang);
    const stalk = new THREE.Mesh(this.stalk, this.wood);
    stalk.scale.set(1, 0.1, 1);
    if (kind === 'letter') {
      this.paper ??= new THREE.MeshStandardMaterial({ map: writingTexture(), roughness: 0.92, side: THREE.DoubleSide });
      stalk.material = this.red;
      const page = new THREE.Mesh(this.letter, this.paper);
      page.position.y = -0.1;
      page.rotation.set(0.05, -0.22, 0.06);
      const loop = new THREE.Mesh(this.thread, this.red);
      loop.position.set(0, -0.1, 0.004);
      hang.add(stalk, page, loop);
    } else {
      const calyx = new THREE.Mesh(this.calyx, this.wood);
      calyx.position.y = -0.1;
      const fruit = new THREE.Mesh(this.mango, this.skin);
      fruit.position.y = -0.094;
      fruit.scale.setScalar(0.125);
      hang.add(stalk, calyx, fruit);
    }
    group.traverse((o) => {
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
    });
    return { group, hang };
  }
}
