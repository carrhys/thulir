/**
 * The plant's rules, as pure functions. Nothing here touches the database or
 * the clock: pass in the history and a "now" and get the plant back.
 */

export const DAY = 86_400_000;
export const HOLD = 7 * DAY;
export const BUD_OPENS_AFTER = 2 * DAY;

export type Kind = 'attempt' | 'voice' | 'conversation' | 'meeting';
export type Stage = 'fresh' | 'asleep' | 'faded' | 'dry';
/** The plant itself is cheerful, hopeful or sleepy. The upset faces are played for the reader: see moods.ts. */
export type Mood = 'cheerful' | 'hopeful' | 'sleepy' | 'sad' | 'angry' | 'dramatic';
export const RHYTHMS = ['daily', 'weekly', 'fortnightly', 'monthly'] as const;
export type Rhythm = (typeof RHYTHMS)[number];

export const LEAVES: Record<Kind, number> = { attempt: 0, voice: 1, conversation: 3, meeting: 3 };

/** Further talks on one day that still make that day's flower fuller. */
export const MOST_MORE = 3;

const PERIOD: Record<Exclude<Rhythm, 'daily'>, number> = { weekly: 7, fortnightly: 14, monthly: 30 };

/**
 * Weekly gives asleep 15, faded 22, dry 36, and longer rhythms keep the same proportions.
 * Daily has its own days: the same proportions would put a plant to sleep over one busy weekend.
 */
export function schedule(rhythm: Rhythm) {
  if (rhythm === 'daily') return { nudges: [2, 4], asleep: 6, faded: 10, dry: 18 };
  const p = PERIOD[rhythm];
  return { nudges: [p, 2 * p], asleep: 2 * p + 1, faded: 3 * p + 1, dry: 5 * p + 1 };
}

export interface PlantEvent {
  id: string;
  kind: Kind;
  at: number;
  /** Calendar day in the plant's own time zone, YYYY-MM-DD. */
  day: string;
  by: string;
  with: string;
  confirmedAt: number | null;
  /** Further talks the same day, up to MOST_MORE. They fill out the flower and earn no leaves. */
  more?: number;
}

export interface Span {
  from: number;
  to: number;
}

export interface Flower {
  eventId: string;
  special: boolean;
  open: boolean;
  /** One member, or two once the other person has added their colour. */
  members: string[];
  day: string;
  more: number;
}

export interface PlantState {
  stage: Stage;
  mood: Mood;
  /** Whole days since the last conversation, not counting held or frozen time. */
  quietDays: number;
  nudge: boolean;
  held: boolean;
  frozen: boolean;
  /** When the current quiet spell began: the last conversation, or the planting. */
  since: number;
  /** False from falling asleep until the second conversation, on a later day. */
  flowersShown: boolean;
  leaves: Record<string, number>;
  flowers: Flower[];
}

export const isTalk = (k: Kind) => k === 'conversation' || k === 'meeting';

export function localDay(at: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/** Total time covered by the spans inside [from, to]; overlaps count once. */
export function covered(spans: Span[], from: number, to: number): number {
  let total = 0;
  let reach = from;
  for (const s of [...spans].sort((a, b) => a.from - b.from)) {
    const start = Math.max(s.from, reach);
    const end = Math.min(s.to, to);
    if (end > start) {
      total += end - start;
      reach = end;
    }
  }
  return total;
}

/**
 * Times when a circle that once had two active members has fewer than two.
 * Before a second person has ever joined, nothing is frozen, so one person
 * can start a plant alone.
 */
export function frozenSpans(active: Span[], now: number): Span[] {
  const marks = active
    .flatMap((s) => [
      { at: s.from, delta: 1 },
      { at: s.to, delta: -1 },
    ])
    .filter((m) => m.at <= now)
    .sort((a, b) => a.at - b.at || b.delta - a.delta);
  const out: Span[] = [];
  let count = 0;
  let established = false;
  let since: number | null = null;
  for (const m of marks) {
    count += m.delta;
    if (count >= 2) {
      established = true;
      if (since !== null && m.at > since) out.push({ from: since, to: m.at });
      since = null;
    } else if (established && since === null) {
      since = m.at;
    }
  }
  if (since !== null) out.push({ from: since, to: Infinity });
  return out;
}

export function readPlant(input: {
  plantedAt: number;
  rhythm: Rhythm;
  /** When a fresh plant was last given another rhythm. Quiet from before then is not judged by the new one. */
  rhythmAt?: number | null;
  events: PlantEvent[];
  active: Span[];
  now: number;
}): PlantState {
  const { plantedAt, rhythm, now } = input;
  const steps = schedule(rhythm);
  const events = input.events.filter((e) => e.at <= now).sort((a, b) => a.at - b.at);
  const frozen = frozenSpans(input.active, now);
  const rhythmAt = input.rhythmAt ?? plantedAt;

  let anchor = plantedAt;
  let holds: Span[] = [];
  let flowersShown = true;
  let wokeOn: string | null = null;

  const quietAt = (t: number) =>
{
    const from = t >= rhythmAt ? Math.max(anchor, rhythmAt) : anchor;
    return Math.max(0, Math.floor((t - from - covered([...holds, ...frozen], from, t)) / DAY));
  };
  const stageFor = (days: number): Stage =>
    days >= steps.dry ? 'dry' : days >= steps.faded ? 'faded' : days >= steps.asleep ? 'asleep' : 'fresh';

  const leaves: Record<string, number> = {};
  const flowers: Flower[] = [];

  for (const e of events) {
    // Growth: the person who logged it gets the larger share of the leaves.
    const n = LEAVES[e.kind];
    const mine = Math.ceil(n / 2);
    if (mine) leaves[e.by] = (leaves[e.by] ?? 0) + mine;
    if (n - mine) leaves[e.with] = (leaves[e.with] ?? 0) + (n - mine);

    if (!isTalk(e.kind)) {
      holds.push({ from: e.at, to: e.at + HOLD });
      continue;
    }

    const confirmed = e.confirmedAt !== null && e.confirmedAt <= now;
    flowers.push({
      eventId: e.id,
      special: e.kind === 'meeting',
      // A second talk the same day opens it at once, so the day's talking shows.
      open: confirmed || (e.more ?? 0) > 0 || now >= e.at + BUD_OPENS_AFTER,
      members: confirmed ? [e.by, e.with] : [e.by],
      day: e.day,
      more: e.more ?? 0,
    });

    if (e.at >= rhythmAt && stageFor(quietAt(e.at)) !== 'fresh') {
      flowersShown = false;
      wokeOn = e.day;
    } else if (!flowersShown && wokeOn !== null && e.day > wokeOn) {
      flowersShown = true;
      wokeOn = null;
    }
    anchor = e.at;
    holds = [];
  }

  anchor = Math.max(anchor, rhythmAt);
  const quietDays = quietAt(now);
  const stage = stageFor(quietDays);
  if (stage !== 'fresh') flowersShown = false;
  const nudge = steps.nudges.includes(quietDays);
  const within = (s: Span) => s.from <= now && now < s.to;

  return {
    stage,
    mood: stage !== 'fresh' ? 'sleepy' : nudge || !flowersShown ? 'hopeful' : 'cheerful',
    quietDays,
    nudge,
    held: holds.some(within),
    frozen: frozen.some(within),
    since: anchor,
    flowersShown,
    leaves,
    flowers,
  };
}
