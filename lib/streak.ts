/** Streaks and what they earn. Pure functions: history in, streak out. */
import { DAY, localDay, type PlantEvent, type Rhythm, type Span } from './plant';

const ROUND: Record<Rhythm, { days: number; one: string; many: string }> = {
  daily: { days: 1, one: 'day', many: 'days' },
  weekly: { days: 7, one: 'week', many: 'weeks' },
  fortnightly: { days: 14, one: 'fortnight', many: 'fortnights' },
  monthly: { days: 30, one: 'month', many: 'months' },
};
export const rounds = (n: number, rhythm: Rhythm) => `${n} ${n === 1 ? ROUND[rhythm].one : ROUND[rhythm].many}`;

/** `at` counts rounds of the plant's own rhythm: days, weeks, fortnights or months. Earned by the longest streak a plant has ever had, so a reward stays when a streak ends. None is for sale. */
export const REWARDS = [
  { id: 'lamp', at: 2, name: 'A little lamp', about: 'A clay lamp burns beside the pot.' },
  { id: 'butterfly', at: 4, name: 'A butterfly', about: 'It has decided to live here.' },
  { id: 'garland', at: 8, name: 'A marigold garland', about: 'Strung round the rim of the pot.' },
  { id: 'lamps', at: 12, name: 'A row of lamps', about: 'Four more, for the evenings.' },
  { id: 'brass', at: 26, name: 'A brass rim', about: 'Polished every morning. By whom, nobody knows.' },
  { id: 'kolam', at: 52, name: 'A golden kolam', about: 'For a streak very few plants ever see.' },
] as const;
export type RewardId = (typeof REWARDS)[number]['id'];

/** Someone in the plant talked, met or bloomed together. */
const COUNTS: ReadonlySet<string> = new Set(['conversation', 'meeting', 'bloom']);

const toDays = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY;
const fromDays = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

export interface Streak {
  count: number;
  best: number;
  /** Somebody has already talked in this round. */
  safe: boolean;
  /** No talk, but someone tried or sent a voice note, so this round will not end the streak. */
  held: boolean;
  round: number;
  /** The last day of this round, YYYY-MM-DD. */
  lastDay: string;
  daysLeft: number;
}

/**
 * A round is one rhythm long, counted from the day of planting. A round with a talk
 * adds one. A round where someone tried, or the plant was resting, neither adds nor
 * ends anything. Only a silent round ends a streak, and only once it is over.
 */
export function readStreak(input: {
  plantedAt: number;
  rhythm: Rhythm;
  timeZone: string;
  events: Pick<PlantEvent, 'kind' | 'day' | 'at'>[];
  frozen: Span[];
  now: number;
}): Streak {
  const { days } = ROUND[input.rhythm];
  const start = toDays(localDay(input.plantedAt, input.timeZone));
  const today = toDays(localDay(input.now, input.timeZone));
  const roundOf = (day: number) => Math.max(0, Math.floor((day - start) / days));
  const talked = new Set<number>();
  const kept = new Set<number>();
  for (const e of input.events) if (e.at <= input.now) (COUNTS.has(e.kind) ? talked : kept).add(roundOf(toDays(e.day)));
  const round = roundOf(today);
  for (const f of input.frozen) {
    const to = Math.min(f.to, input.now);
    for (let r = roundOf(toDays(localDay(f.from, input.timeZone))); r <= roundOf(toDays(localDay(to, input.timeZone))); r++) kept.add(r);
  }
  let count = 0, best = 0;
  for (let r = 0; r <= round; r++) {
    if (talked.has(r)) best = Math.max(best, ++count);
    else if (r < round && !kept.has(r)) count = 0;
  }
  const last = start + (round + 1) * days - 1;
  return { count, best, safe: talked.has(round), held: !talked.has(round) && kept.has(round), round, lastDay: fromDays(last), daysLeft: last - today };
}
