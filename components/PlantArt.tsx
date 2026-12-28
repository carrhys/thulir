import { TEAR, UPSET, type Mood } from './faces';
import { shapePlant, GROUND, POT_TOP, type Bloom, type Branch } from './plant-shape';

export interface Look {
  leaf: string;
  leafDry: string;
  tender: string;
  stem: string;
  stemDry: string;
  pot: string;
  stripe: string;
  face: string;
  /** Draw outlines: none, a pen line round each fill, or line only. */
  line?: { colour: string; only?: boolean };
}

export const paintedHouse: Look = {
  leaf: '#1f7a4d',
  leafDry: '#9a6a3a',
  tender: '#ef8a63',
  stem: '#2c5e3f',
  stemDry: '#7d5a3c',
  pot: '#fdfbf4',
  stripe: '#b5382a',
  face: '#4a1510',
};

const LEAF = 'M0 0C6 -11 20 -13 35 0C20 13 6 11 0 0Z';
const PETAL = 'M0 0C-10 -7 -9 -21 0 -25C9 -21 10 -7 0 0Z';

const mix = (a: string, b: string, t: number) => `color-mix(in oklab, ${a} ${Math.round((1 - t) * 100)}%, ${b})`;

/**
 * droop: 0 upright, 1 dry. dryness: 0 green, 1 brown. bloom: 1 flowers open, 0 closed.
 * The three are separate so each can move at its own pace.
 */
export function PlantArt(props: {
  branches: Branch[];
  blooms: Bloom[];
  droop: number;
  dryness: number;
  bloom: number;
  mood: Mood;
  look?: Look;
  title: string;
}) {
  const { look = paintedHouse, dryness, bloom, mood } = props;
  const plant = shapePlant(props.branches, props.blooms, props.droop);
  const only = look.line?.only;
  const pen = look.line ? { stroke: look.line.colour, strokeWidth: only ? 2 : 1.4 } : {};
  const stem = only ? look.line!.colour : mix(look.stem, look.stemDry, dryness);

  const leaf = (l: (typeof plant.seedLeaves)[number], key: number) => {
    // Low leaves brown first, so a fading plant still holds green at its tips.
    const brown = Math.max(0, Math.min(1, dryness * 1.7 - l.rank * 0.7));
    const base = l.tender ? mix(look.leaf, look.tender, 0.85) : look.leaf;
    return (
      <g key={key} transform={`translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${l.turn.toFixed(1)}) scale(${Math.max(0, l.size).toFixed(3)})`}>
        <path d={LEAF} fill={only ? 'none' : mix(base, look.leafDry, brown)} {...pen} />
        <path d="M3 0H29" stroke={look.line?.colour ?? '#ffffff'} strokeOpacity={look.line ? 0.7 : 0.28} strokeWidth="1.3" strokeLinecap="round" />
      </g>
    );
  };

  return (
    <svg viewBox="0 0 400 470" role="img" aria-label={props.title} className="plant-art">
      <g transform={`translate(200 ${POT_TOP}) scale(${plant.zoom.toFixed(3)}) translate(-200 ${-POT_TOP})`}>
      <path d={plant.trunk} fill="none" stroke={stem} strokeWidth={only ? 2.4 : plant.trunkWidth} strokeLinecap="round" />
      {plant.seedLeaves.map(leaf)}
      {plant.limbs.map((b) => (
        <g key={b.memberId}>
          <path d={b.d} fill="none" stroke={stem} strokeWidth={only ? 2.2 : b.width} strokeLinecap="round" />
          {b.leaves.map(leaf)}
          {/* A thread tied round the branch in its owner's colour. */}
          <g transform={`translate(${b.knot.x.toFixed(1)} ${b.knot.y.toFixed(1)}) rotate(${b.knot.turn.toFixed(1)})`}>
            <rect x="-4.5" y="-6" width="9" height="12" rx="2.5" fill={b.colour} />
            <path d="M0 5C-3 11 -6 13 -7 19M1 5C3 10 4 13 3 20" fill="none" stroke={b.colour} strokeWidth="2.4" strokeLinecap="round" transform={`rotate(${(-b.knot.turn).toFixed(1)})`} />
          </g>
          {b.flowers.map((f) => (
            <FlowerArt key={f.id} {...f} openness={f.open ? bloom : 0} dryness={dryness} look={look} />
          ))}
        </g>
      ))}
      </g>

      <g>
        <path d={`M142 ${POT_TOP + 14}H258L246 ${GROUND - 6}Q245 ${GROUND + 2} 236 ${GROUND + 2}H164Q155 ${GROUND + 2} 154 ${GROUND - 6}Z`} fill={only ? 'none' : look.pot} {...pen} />
        {!only &&
          [0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M${162 + i * 17} ${GROUND + 2}v-13h8v13z`} fill={look.stripe} />
          ))}
        <rect x="134" y={POT_TOP} width="132" height="18" rx="5" fill={only ? 'none' : look.stripe} {...pen} />
        <Face mood={mood} colour={only ? look.line!.colour : look.face} />
      </g>
    </svg>
  );
}

export function FlowerArt(f: {
  x: number;
  y: number;
  turn: number;
  size: number;
  colours: string[];
  special: boolean;
  more?: number;
  openness: number;
  dryness: number;
  look: Look;
}) {
  const petals = f.special ? 8 : 6;
  const o = f.openness;
  const tone = (i: number) => mix(f.colours[i % f.colours.length]!, f.look.leafDry, f.dryness * 0.55);
  const edge = f.look.line ? { stroke: f.look.line.colour, strokeWidth: 1.2 } : { stroke: '#00000022', strokeWidth: 0.8 };
  // A closed flower is the same petals folded forward along the stem.
  const spread = (i: number) => (i - (petals - 1) / 2) * (8 + (360 / petals - 8) * o);
  return (
    <g transform={`translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) rotate(${(f.turn + 90).toFixed(1)}) scale(${f.size * (1 + 0.06 * (f.more ?? 0))})`}>
      {f.special && o > 0.02 &&
        Array.from({ length: petals }, (_, i) => (
          <path key={`b${i}`} d={PETAL} fill={tone(i + 1)} {...edge} transform={`rotate(${spread(i) + (22.5 * o)}) scale(${1.32 * o})`} />
        ))}
      {Array.from({ length: petals }, (_, i) => (
        <path key={i} d={PETAL} fill={tone(i)} {...edge} transform={`rotate(${spread(i).toFixed(1)}) scale(${(0.72 + 0.2 * o).toFixed(2)} ${(0.86 + 0.1 * o).toFixed(2)})`} />
      ))}
      {o > 0.02 &&
        Array.from({ length: (f.more ?? 0) * petals }, (_, i) => {
          const ring = Math.floor(i / petals) + 1;
          return <path key={`m${i}`} d={PETAL} fill={tone(i + ring)} {...edge} transform={`rotate(${spread(i % petals) + ring * 27 * o}) scale(${(0.86 - ring * 0.17) * o})`} />;
        })}
      <circle r={7 * o} fill="#f6c02f" />
      <circle r={3 * o} fill="#a8631a" />
      {o < 0.6 && <path d="M-8 -3Q0 -13 8 -3Q6 5 0 6Q-6 5 -8 -3Z" fill={mix(f.look.leaf, f.look.leafDry, f.dryness)} opacity={1 - o / 0.6} />}
    </g>
  );
}

function Face({ mood, colour }: { mood: Mood; colour: string }) {
  const y = POT_TOP + 45;
  const s = { fill: 'none', stroke: colour, strokeWidth: 3.2, strokeLinecap: 'round' as const };
  if (mood === 'sleepy')
    return (
      <g {...s}>
        <path d={`M176 ${y}q6 6 12 0M212 ${y}q6 6 12 0M196 ${y + 15}h8`} />
      </g>
    );
  const upset = UPSET[mood];
  if (upset)
    return (
      <g transform={`translate(${200 - 256 * 0.19} ${y - 98 * 0.19}) scale(0.19)`} strokeLinecap="round">
        {[148, 364].map((x) => <ellipse key={x} cx={x} cy="98" rx={upset.eye[0] * 1.1} ry={upset.eye[1] * 1.1} fill={colour} />)}
        {[...upset.brows, upset.mouth].map((d) => <path key={d} d={d} fill="none" stroke={colour} strokeWidth="16" />)}
        {upset.tears.map((d) => <path key={d} d={d} fill={TEAR} />)}
      </g>
    );
  const up = mood === 'hopeful' ? -2.5 : 0;
  return (
    <g>
      <circle cx="182" cy={y + up} r="4.4" fill={colour} />
      <circle cx="218" cy={y + up} r="4.4" fill={colour} />
      {mood === 'hopeful' ? (
        <path d={`M194 ${y + 13}q6 4 12 0M175 ${y - 13}q6 -4 12 -2M213 ${y - 15}q6 -2 12 2`} {...s} strokeWidth="2.6" />
      ) : (
        <path d={`M189 ${y + 9}q11 12 22 0`} {...s} />
      )}
    </g>
  );
}
