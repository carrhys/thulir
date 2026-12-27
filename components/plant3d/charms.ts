import * as THREE from 'three';

/** A mango on the branch of the person who told a story. */
export interface Charm {
  id: string;
  memberId: string;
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

/** Every mango shares these shapes. */
export class CharmMaker {
  private readonly mango = mangoGeometry();
  private readonly stalk = new THREE.CylinderGeometry(0.006, 0.009, 1, 7).translate(0, -0.5, 0);
  private readonly calyx = new THREE.ConeGeometry(0.03, 0.028, 7);
  private readonly skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, envMapIntensity: 0.9 });
  private readonly wood = new THREE.MeshStandardMaterial({ color: '#6d5a34', roughness: 0.8 });

  /** `hang` is the part that swings and always points down. */
  make(): { group: THREE.Group; hang: THREE.Group } {
    const group = new THREE.Group(), hang = new THREE.Group();
    group.add(hang);
    const stalk = new THREE.Mesh(this.stalk, this.wood);
    stalk.scale.set(1, 0.1, 1);
    const calyx = new THREE.Mesh(this.calyx, this.wood);
    calyx.position.y = -0.1;
    const fruit = new THREE.Mesh(this.mango, this.skin);
    fruit.position.y = -0.094;
    fruit.scale.setScalar(0.125);
    hang.add(stalk, calyx, fruit);
    group.traverse((o) => {
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
    });
    return { group, hang };
  }
}
