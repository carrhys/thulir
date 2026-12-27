import * as THREE from 'three';
import { TEAR, UPSET, type Mood } from '../faces';

/** Every surface is drawn here in code, so the app downloads no image files. */

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth noise that repeats every `wrap` cells, so textures tile. */
function noise(x: number, y: number, wrap: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const f = x - xi, g = y - yi;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const at = (a: number, b: number) => hash(((a % wrap) + wrap) % wrap, ((b % wrap) + wrap) % wrap);
  return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
}
export function fbm(x: number, y: number, wrap: number, octaves = 4) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * f, y * f, wrap * f);
    amp *= 0.5;
    f *= 2;
  }
  return sum / (1 - 0.5 ** octaves);
}

function field(w: number, h: number, fn: (u: number, v: number) => number) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = fn((x + 0.5) / w, (y + 0.5) / h);
  return out;
}
function toTexture(w: number, h: number, fill: (i: number, x: number, y: number, px: Uint8Array) => void, colour: boolean) {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      px[i + 3] = 255;
      fill(i, x, y, px);
    }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
/** Turns a height field into the bumps the light catches. */
function normals(hf: Float32Array, w: number, h: number, strength: number) {
  const at = (x: number, y: number) => hf[((y + h) % h) * w + ((x + w) % w)]!;
  return toTexture(w, h, (i, x, y, px) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const n = 1 / Math.hypot(dx, dy, 1);
    px[i] = (-dx * n * 0.5 + 0.5) * 255;
    px[i + 1] = (-dy * n * 0.5 + 0.5) * 255;
    px[i + 2] = (n * 0.5 + 0.5) * 255;
  }, false);
}
const byte = (v: number) => Math.max(0, Math.min(255, v * 255));

/** v runs along the leaf, u across it. Veins leave the midrib at a slant and curve to the tip. */
export function leafTextures() {
  const w = 256, h = 512;
  const vein = field(w, h, (u, v) => {
    const side = Math.abs(u - 0.5) * 2;
    const mid = Math.exp(-((side / (0.045 * (1.25 - v))) ** 2));
    const along = v - side * 0.2 - side * side * 0.09 + (u < 0.5 ? 0.035 : 0);
    const k = along * 9;
    const d = Math.abs(k - Math.round(k));
    const ribs = Math.exp(-((d / (0.075 * (1.15 - side * 0.7))) ** 2)) * (1 - side * 0.55);
    const net = 1 - Math.abs(fbm(u * 26, v * 52, 52, 2) * 2 - 1);
    return Math.max(mid, ribs * 0.72, net ** 9 * 0.24);
  });
  const height = field(w, h, (u, v) => {
    const i = Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w));
    return -vein[i]! * 0.9 + fbm(u * 16, v * 32, 32, 3) * 0.5;
  });
  const map = toTexture(w, h, (i, x, y, px) => {
    const n = vein[y * w + x]!;
    const blotch = 0.8 + 0.28 * fbm((x / w) * 5, (y / h) * 10, 10, 4);
    px[i] = byte(blotch * (0.82 + n * 0.3));
    px[i + 1] = byte(blotch * (0.86 + n * 0.16));
    px[i + 2] = byte(blotch * (0.76 + n * 0.24));
  }, true);
  return { map, normalMap: normals(height, w, h, 1.5) };
}

export function petalTextures() {
  const w = 256, h = 256;
  const line = field(w, h, (u, v) => {
    const fan = (u - 0.5) / (0.35 + v * 0.65);
    const wob = fbm(u * 6, v * 6, 6, 2) * 0.5;
    const d = Math.abs(Math.sin((fan * 20 + wob) * Math.PI));
    return (1 - d) ** 3 * (1 - v * 0.55);
  });
  const map = toTexture(w, h, (i, x, y, px) => {
    const c = 0.93 + 0.1 * fbm((x / w) * 6, (y / h) * 6, 6, 3) - line[y * w + x]! * 0.17;
    px[i] = byte(c);
    px[i + 1] = px[i + 2] = byte(c * 0.985);
  }, true);
  return { map, normalMap: normals(line, w, h, 1.6) };
}

export function barkNormal() {
  return normals(field(128, 256, (u, v) => fbm(u * 10, v * 5, 10, 4) + 0.35 * fbm(u * 24, v * 3, 24, 2)), 128, 256, 2.4);
}

/** Hand-limed plaster: broad trowel marks under a fine grain. */
export function plaster() {
  const n = 512;
  const hf = field(n, n, (u, v) => fbm(u * 5 + fbm(u * 3, v * 3, 3, 2), v * 5, 5, 6));
  const map = toTexture(n, n, (i, x, y, px) => {
    const c = 0.86 + 0.18 * hf[y * n + x]!;
    px[i] = px[i + 1] = px[i + 2] = byte(c);
  }, true);
  map.repeat.set(3, 2);
  const normalMap = normals(hf, n, n, 3.2);
  normalMap.repeat.set(3, 2);
  return { map, normalMap };
}

/** Red oxide floors are rubbed by hand until they shine, unevenly. */
export function oxide() {
  const n = 512;
  const hf = field(n, n, (u, v) => fbm(u * 7, v * 7, 7, 5));
  const map = toTexture(n, n, (i, x, y, px) => {
    const c = 0.78 + 0.34 * hf[y * n + x]!;
    px[i] = px[i + 1] = px[i + 2] = byte(c);
  }, true);
  const roughnessMap = toTexture(n, n, (i, x, y, px) => {
    px[i] = px[i + 1] = px[i + 2] = byte(0.45 + 0.6 * hf[(y * n + x * 3) % (n * n)]!);
  }, false);
  for (const t of [map, roughnessMap]) t.repeat.set(4, 4);
  return { map, roughnessMap };
}

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Rub grain into whatever is already painted, so it looks worn rather than printed. */
function wear(c: CanvasRenderingContext2D, w: number, h: number, dots: number, alpha: number) {
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < dots; i++) {
    c.fillStyle = `rgba(0,0,0,${hash(i, 1) * alpha})`;
    c.beginPath();
    c.arc(hash(i, 2) * w, hash(i, 3) * h, 0.5 + hash(i, 4) * 2.2, 0, 7);
    c.fill();
  }
  c.globalCompositeOperation = 'source-over';
}

/** Rice flour poured from the fingers: loops round a ring of dots. */
export function kolam() {
  const s = 1024;
  return canvas(s, s, (c) => {
    c.translate(s / 2, s / 2);
    c.strokeStyle = c.fillStyle = '#fff6e8';
    c.lineCap = 'round';
    // One unbroken line that crosses itself five times round, with a dot in every cell.
    const mid = 292, wave = 150, lobes = 16;
    for (let pass = 0; pass < 3; pass++) {
      c.globalAlpha = 0.55;
      let from: [number, number] | null = null;
      for (let i = 0; i <= 1500; i++) {
        const a = (i / 1500) * Math.PI * 10;
        const r = mid + wave * Math.cos((a * lobes) / 5) + (fbm(i / 40, pass * 7, 64, 2) - 0.5) * 5;
        const to: [number, number] = [Math.cos(a) * r, Math.sin(a) * r];
        if (from) {
          c.lineWidth = 3.4 + 3.4 * noise(i / 14, pass * 3, 128);
          c.beginPath();
          c.moveTo(...from);
          c.lineTo(...to);
          c.stroke();
        }
        from = to;
      }
    }
    c.globalAlpha = 0.95;
    for (let i = 0; i < lobes * 2; i++)
      for (const k of i % 2 ? [0.25, -0.65] : [0.65, -0.25]) {
        const a = (i / lobes) * Math.PI, r = mid + wave * k;
        c.beginPath();
        c.arc(Math.cos(a) * r, Math.sin(a) * r, 5 + 2 * hash(i, k), 0, 7);
        c.fill();
      }
    c.globalAlpha = 0.9;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      c.beginPath();
      c.arc(Math.cos(a) * 486, Math.sin(a) * 486, i % 2 ? 4 : 6.5, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    c.setTransform(1, 0, 0, 1, 0, 0);
    wear(c, s, s, 16000, 0.75);
  });
}

/** Whitewash with red bands, as on temple and village walls. */
export function potPaint() {
  const w = 2048, h = 512;
  return canvas(w, h, (c) => {
    c.fillStyle = '#b3614a';
    c.fillRect(0, 0, w, h);
    const lime = canvas(w, h, (d) => {
      d.fillStyle = '#f6f0e3';
      d.fillRect(0, 0, w, h);
      const n = 24, bw = w / n;
      d.fillStyle = '#a5301f';
      for (let i = 0; i < n; i++) {
        d.beginPath();
        const x = i * bw + bw * 0.25;
        d.moveTo(x + hash(i, 5) * 3, h - 92 + hash(i, 6) * 6);
        d.lineTo(x + bw * 0.5 + hash(i, 7) * 3, h - 92 + hash(i, 8) * 6);
        d.lineTo(x + bw * 0.5, h);
        d.lineTo(x, h);
        d.fill();
      }
      wear(d, w, h, 9000, 0.55);
    });
    c.drawImage(lime.image as HTMLCanvasElement, 0, 0);
    for (let i = 0; i < 90; i++) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(120,80,50,.10)');
      g.addColorStop(1, 'rgba(120,80,50,0)');
      c.fillStyle = g;
      c.fillRect(hash(i, 9) * w, 0, 4 + hash(i, 10) * 26, h * hash(i, 11));
    }
  });
}

export type { Mood };
export interface FaceState {
  mood: Mood;
  /** 0 open, 1 shut. */
  blink: number;
  lookX: number;
  lookY: number;
  /** How far the mouth is open while it speaks, 0 to 1. */
  say?: number;
}
export function face() {
  const el = document.createElement('canvas');
  el.width = 512;
  el.height = 256;
  const c = el.getContext('2d')!;
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  let last = '';
  const draw = (s: FaceState) => {
    const shut = s.mood === 'sleepy' ? Math.max(s.blink, 0) : s.blink;
    const say = s.say ?? 0;
    const key = [s.mood, shut.toFixed(1), s.lookX.toFixed(1), s.lookY.toFixed(1), say.toFixed(1)].join();
    if (key === last) return;
    last = key;
    c.clearRect(0, 0, 512, 256);
    c.strokeStyle = c.fillStyle = '#4a1a12';
    c.lineCap = 'round';
    c.lineWidth = 13;
    const dx = s.lookX * 9, dy = s.lookY * 7 - (s.mood === 'hopeful' ? 6 : 0);
    const upset = UPSET[s.mood];
    const [wide, high] = upset?.eye ?? [18, 20];
    for (const x of [148, 364]) {
      c.beginPath();
      if (shut > 0.6) {
        c.moveTo(x - 30, 96);
        c.quadraticCurveTo(x, 122, x + 30, 96);
        c.stroke();
      } else {
        c.ellipse(x + dx, 98 + dy, wide, high * (1 - shut), 0, 0, 7);
        c.fill();
        c.fillStyle = '#f6f0e3';
        c.beginPath();
        c.arc(x + dx + 6, 91 + dy, 5 * (1 - shut), 0, 7);
        c.fill();
        c.fillStyle = '#4a1a12';
      }
    }
    c.beginPath();
    if (say > 0.08) {
      if (upset) for (const d of upset.brows) c.stroke(new Path2D(d));
      c.beginPath();
      c.ellipse(256, 164, 30 - say * 6, 5 + say * 23, 0, 0, 7);
      c.fill();
      c.beginPath();
    } else if (upset) {
      for (const d of [...upset.brows, upset.mouth]) c.stroke(new Path2D(d));
    } else if (s.mood === 'cheerful') {
      c.moveTo(206, 146);
      c.quadraticCurveTo(256, 204, 306, 146);
    } else if (s.mood === 'hopeful') {
      c.moveTo(228, 158);
      c.quadraticCurveTo(256, 178, 284, 158);
    } else {
      c.moveTo(240, 164);
      c.quadraticCurveTo(256, 169, 272, 164);
    }
    c.stroke();
    c.fillStyle = upset?.cheeks ?? 'rgba(214,92,70,.28)';
    for (const x of [92, 420]) {
      c.beginPath();
      c.ellipse(x, 148, 32, 19, 0, 0, 7);
      c.fill();
    }
    c.fillStyle = TEAR;
    for (const d of upset?.tears ?? []) c.fill(new Path2D(d));
    t.needsUpdate = true;
  };
  return { texture: t, draw };
}

/** Soft round shadow where the pot meets the floor. */
export function contactShadow() {
  return canvas(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 50, 128, 128, 126);
    g.addColorStop(0, 'rgba(25,4,0,.6)');
    g.addColorStop(0.45, 'rgba(25,4,0,.25)');
    g.addColorStop(1, 'rgba(25,4,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
}

/** Long grain with a few darker streaks, running left to right. The material gives the colour. */
export function wood() {
  const w = 512, h = 512;
  const hf = field(w, h, (u, v) => 0.6 * fbm(u * 2, v * 34, 34, 4) + 0.4 * fbm(u * 5 + 9, v * 90, 90, 2));
  const map = toTexture(w, h, (i, x, y, px) => {
    const n = hf[y * w + x]!;
    const c = 0.72 + 0.42 * n - (n < 0.36 ? (0.36 - n) * 0.9 : 0);
    px[i] = byte(c);
    px[i + 1] = byte(c * 0.985);
    px[i + 2] = byte(c * 0.96);
  }, true);
  const normalMap = normals(hf, w, h, 0.9);
  for (const t of [map, normalMap]) t.repeat.set(3, 3);
  return { map, normalMap };
}

/** A pot in one colour, dipped in another, with flecks in the glaze. */
export function dippedPot(top: string, dip: string, fleck: string) {
  const w = 1024, h = 512;
  return canvas(w, h, (c) => {
    c.fillStyle = top;
    c.fillRect(0, 0, w, h);
    c.fillStyle = dip;
    c.beginPath();
    c.moveTo(0, h);
    // Whole waves, so the two ends meet.
    for (let x = 0; x <= w; x += 8) c.lineTo(x, h - 118 + Math.sin((x / w) * Math.PI * 4) * 7 + Math.sin((x / w) * Math.PI * 10) * 3);
    c.lineTo(w, h);
    c.fill();
    c.fillStyle = fleck;
    for (let i = 0; i < 520; i++) {
      c.globalAlpha = 0.18 + hash(i, 21) * 0.4;
      c.beginPath();
      c.ellipse(hash(i, 22) * w, hash(i, 23) * h, 0.8 + hash(i, 24) * 2.4, 0.8 + hash(i, 25) * 1.8, hash(i, 26) * 3, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  });
}

/** Trees and rooftops far outside, out of focus. White is sky, so the material can colour the hour. */
export function outside() {
  const w = 160, h = 120;
  const small = canvas(w, h, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      c.fillStyle = `rgba(255,250,240,${0.3 + hash(i, 31) * 0.3})`;
      c.fillRect(hash(i, 32) * w, 10 + hash(i, 33) * 40, 20 + hash(i, 34) * 40, 5);
    }
    for (let i = 0; i < 12; i++) {
      const g = 176 + hash(i, 35) * 40;
      c.fillStyle = `rgb(${g},${g - 6},${g - 10})`;
      const tall = 10 + hash(i, 36) * 20;
      c.fillRect(i * 14 - 4 + hash(i, 37) * 6, h - 26 - tall, 9 + hash(i, 38) * 7, tall + 26);
    }
    for (let i = 0; i < 46; i++) {
      c.fillStyle = `rgb(${96 + hash(i, 39) * 50},${140 + hash(i, 40) * 44},${88 + hash(i, 41) * 34})`;
      c.beginPath();
      c.arc((i / 45) * w, h - 14 + hash(i, 42) * 10, 7 + hash(i, 43) * 9, 0, 7);
      c.fill();
    }
  });
  // Shrinking and stretching is a blur every browser can draw.
  const tiny = canvas(40, 30, (c) => c.drawImage(small.image as HTMLCanvasElement, 0, 0, 40, 30));
  return canvas(640, 480, (c) => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(small.image as HTMLCanvasElement, 0, 0, 640, 480);
    c.globalAlpha = 0.75;
    c.drawImage(tiny.image as HTMLCanvasElement, 0, 0, 640, 480);
  });
}

/** Somebody's half-finished work. */
export function laptopScreen() {
  return canvas(512, 320, (c) => {
    c.fillStyle = '#1d2740';
    c.fillRect(0, 0, 512, 320);
    c.fillStyle = '#2b3958';
    c.fillRect(0, 0, 112, 320);
    const ink = ['#7fd1c1', '#ffd23f', '#9fb4e8', '#f29b8a'];
    for (let i = 0; i < 14; i++) {
      c.fillStyle = ink[Math.floor(hash(i, 51) * 4)]!;
      c.fillRect(140 + Math.floor(hash(i, 52) * 3) * 22, 28 + i * 20, 60 + hash(i, 53) * 220, 7);
      if (i < 9) {
        c.fillStyle = '#5a6c98';
        c.fillRect(18, 30 + i * 26, 40 + hash(i, 54) * 40, 6);
      }
    }
  });
}
