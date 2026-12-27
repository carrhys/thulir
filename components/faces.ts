/** The plant's sad, angry and dramatic faces, on the same 512 by 256 space as the painted pot. */
import type { Mood } from '../lib/plant';
export type { Mood };

export interface Upset {
  brows: string[];
  mouth: string;
  tears: string[];
  /** How wide the eyes open, up and down. */
  eye: [number, number];
  cheeks: string;
}
const tear = (x: number, y: number, s: number) =>
  `M${x} ${y}C${x + 5 * s} ${y + 11 * s} ${x + 11 * s} ${y + 16 * s} ${x + 11 * s} ${y + 24 * s}A${11 * s} ${11 * s} 0 0 1 ${x - 11 * s} ${y + 24 * s}C${x - 11 * s} ${y + 16 * s} ${x - 5 * s} ${y + 11 * s} ${x} ${y}Z`;

export const UPSET: Partial<Record<Mood, Upset>> = {
  sad: {
    brows: ['M108 66Q138 46 174 38', 'M404 66Q374 46 338 38'],
    mouth: 'M214 186Q256 142 298 186',
    tears: [tear(116, 122, 1.8)],
    eye: [21, 24],
    cheeks: 'rgba(214,92,70,.28)',
  },
  angry: {
    brows: ['M100 34L190 74', 'M412 34L322 74'],
    mouth: 'M208 182Q256 136 304 182',
    tears: [],
    eye: [19, 15],
    cheeks: 'rgba(214,40,30,.5)',
  },
  dramatic: {
    brows: ['M100 58Q132 20 180 22', 'M412 58Q380 20 332 22'],
    mouth: 'M196 176Q211 150 226 172T256 172T286 172T316 168',
    tears: [tear(112, 122, 1.8), tear(400, 122, 1.8), tear(150, 176, 1.4), tear(362, 176, 1.4)],
    eye: [25, 28],
    cheeks: 'rgba(214,92,70,.4)',
  },
};
export const TEAR = '#4fa3dc';
