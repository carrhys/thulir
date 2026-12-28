/** Geometry for the drawn plant. Pure numbers in, pure numbers out. */

export interface Branch {
  memberId: string;
  colour: string;
  name: string | null;
  leaves: number;
}
export interface Bloom {
  id: string;
  memberId: string;
  colours: string[];
  special: boolean;
  /** Further talks that day, 0 to 3. Each adds a ring of petals. */
  more?: number;
  open: boolean;
}

type P = [number, number];
export const GROUND = 430;
export const POT_TOP = 338;
const BASE: P = [200, POT_TOP + 4];
const MOST_LEAVES = 14;
const MOST_BLOOMS = 4;

const bezier = (a: P, c: P, b: P, t: number): P => [
  (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
  (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
];
const heading = (a: P, c: P, b: P, t: number) =>
  (Math.atan2(
    2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1]),
    2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0]),
  ) *
    180) /
  Math.PI;
/** Turn an angle part of the way toward straight down. */
const sag = (deg: number, amount: number) => {
  const diff = ((90 - deg + 540) % 360) - 180;
  return deg + diff * amount;
};
const path = (a: P, c: P, b: P) =>
  `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;

/** `droop` runs from 0 (upright) to 1 (dry). */
export function shapePlant(branches: Branch[], blooms: Bloom[], droop: number) {
  const total = branches.reduce((n, b) => n + b.leaves, 0);
  const height = 52 + 118 * (1 - Math.exp(-total / 16));
  const top: P = [200 + 5 * droop, BASE[1] - height * (1 - 0.06 * droop)];
  const bend: P = [190, BASE[1] - height * 0.5];
  const n = branches.length;

  const limbs = branches.map((b, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const f = n <= 2 ? 0.94 - i * 0.16 : 0.97 - (i * 0.62) / (n - 1);
    const from = bezier(BASE, bend, top, f);
    const long = b.leaves > 0 ? 40 + 112 * (1 - Math.exp(-b.leaves / 9)) : 22;
    const lift = n <= 2 ? 0.86 : 0.92 - 0.2 * Math.floor(i / 2);
    const to: P = [
      from[0] + side * long * (0.72 + 0.16 * droop),
      from[1] - long * (lift - 0.95 * droop),
    ];
    const via: P = [from[0] + side * long * (0.5 + 0.2 * droop), from[1] - long * (0.22 + 0.18 * droop)];

    const shown = Math.min(b.leaves, MOST_LEAVES);
    const leaves = Array.from({ length: Math.ceil(shown) }, (_, k) => {
      const t = Math.min(1, 0.22 + (0.78 * (k + 1)) / (shown + 0.4));
      const at = bezier(from, via, to, t);
      const flip = k % 2 === 0 ? -1 : 1;
      const wobble = ((k * 37 + i * 53) % 17) - 8;
      return {
        x: at[0],
        y: at[1],
        turn: sag(heading(from, via, to, t) + flip * 48 + wobble, droop * 0.72),
        size: (0.86 + ((k * 29 + i * 11) % 10) / 34) * Math.min(1, shown - k),
        /** New growth on a mango or a rose comes in copper before it greens. */
        tender: k >= Math.floor(shown) - 1,
        /** The first leaves to go brown are the lowest ones. */
        rank: k / Math.max(1, shown),
      };
    });

    const mine = blooms.filter((x) => x.memberId === b.memberId).slice(-MOST_BLOOMS).reverse();
    const flowers = mine.map((x, k) => {
      // Short branches need wider gaps, or their flowers pile up.
      const t = Math.max(0.12, 1 - k * Math.max(0.23, 34 / long));
      const at = bezier(from, via, to, t);
      const dir = heading(from, via, to, t);
      const flip = k % 2 === 0 ? 0 : side * -1;
      const rad = ((dir + flip * 90) * Math.PI) / 180;
      const reach = k === 0 ? 8 : 20;
      return {
        ...x,
        x: at[0] + Math.cos(rad) * reach,
        y: at[1] + Math.sin(rad) * reach,
        turn: sag(dir + flip * 60, droop * 0.8),
        size: k === 0 ? 1 : 0.84,
      };
    });

    return {
      ...b,
      side,
      d: path(from, via, to),
      width: 3 + Math.min(3, b.leaves * 0.18),
      knot: { ...toXY(bezier(from, via, to, 0.14)), turn: heading(from, via, to, 0.14) },
      tip: toXY(to),
      leaves,
      flowers,
    };
  });

  return {
    /** A seedling is drawn larger, so it is not lost against the wall. */
    zoom: 1 + 0.6 * Math.exp(-total / 10),
    trunk: path(BASE, bend, top),
    trunkWidth: 5 + Math.min(5, total * 0.14),
    seedLeaves: [-1, 1].map((s) => ({
      x: top[0],
      y: top[1],
      turn: sag(-90 + s * 42, droop * 0.7),
      size: 0.95,
      tender: true,
      rank: 1,
    })),
    limbs,
  };
}

const toXY = (p: P) => ({ x: p[0], y: p[1] });
