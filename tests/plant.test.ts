import { describe, expect, it } from 'vitest';
import { DAY, HOLD, frozenSpans, localDay, readPlant, schedule, type Kind, type PlantEvent, type Span } from '@/lib/plant';

const T0 = Date.UTC(2026, 0, 1, 6);
const both: Span[] = [{ from: T0, to: Infinity }, { from: T0, to: Infinity }];
let n = 0;
const ev = (kind: Kind, day: number, confirmedDay: number | null = null, by = 'a', other = 'b'): PlantEvent => ({
  id: `e${n++}`, kind, at: T0 + day * DAY, day: localDay(T0 + day * DAY, 'Asia/Kolkata'), by, with: other,
  confirmedAt: confirmedDay === null ? null : T0 + confirmedDay * DAY,
});
const at = (day: number, events: PlantEvent[] = [], active = both) =>
  readPlant({ plantedAt: T0, rhythm: 'weekly', events, active, now: T0 + day * DAY });

describe('stages, weekly rhythm', () => {
  it.each([[0, 'fresh'], [14.9, 'fresh'], [15, 'asleep'], [21.9, 'asleep'], [22, 'faded'], [35.9, 'faded'], [36, 'dry'], [300, 'dry']])(
    'day %s is %s', (d, stage) => expect(at(d as number).stage).toBe(stage));
  it('nudges on days 7 and 14 only', () => {
    const days = Array.from({ length: 60 }, (_, d) => d).filter((d) => at(d).nudge);
    expect(days).toEqual([7, 14]);
  });
  it('is never sad', () => {
    for (let d = 0; d < 60; d++) expect(['cheerful', 'hopeful', 'sleepy']).toContain(at(d).mood);
  });
  it('scales for other rhythms', () => {
    expect(schedule('weekly')).toEqual({ nudges: [7, 14], asleep: 15, faded: 22, dry: 36 });
    expect(schedule('fortnightly').asleep).toBe(29);
  });
});

describe('a daily plant', () => {
  const daily = (day: number, events: PlantEvent[] = [], rhythmAt: number | null = null) =>
    readPlant({ plantedAt: T0, rhythm: 'daily', rhythmAt, events, active: both, now: T0 + day * DAY });
  it('stays awake over a busy weekend, then rests', () => {
    expect([1, 2, 4, 5.9, 6, 10, 18].map((d) => daily(d).stage)).toEqual(['fresh', 'fresh', 'fresh', 'fresh', 'asleep', 'faded', 'dry']);
  });
  it('does not judge the days before the rhythm changed', () => {
    const talks = [ev('conversation', 0), ev('conversation', 9)];
    expect(daily(10, talks).flowersShown).toBe(false);
    expect(daily(10, talks, T0 + 10 * DAY)).toMatchObject({ flowersShown: true, stage: 'fresh' });
    // Eight quiet days on a weekly plant do not turn into sleep on the day it becomes daily.
    expect(daily(18, talks).stage).toBe('asleep');
    expect(daily(18, talks, T0 + 17 * DAY)).toMatchObject({ stage: 'fresh', quietDays: 1 });
    expect(daily(23, talks, T0 + 17 * DAY).stage).toBe('asleep');
    expect(daily(23, [...talks, ev('conversation', 23)], T0 + 17 * DAY).flowersShown).toBe(false);
  });
});

describe('water', () => {
  it('holds for seven days and adds no growth', () => {
    const e = [ev('attempt', 10)];
    expect(at(17, e).quietDays).toBe(10);
    expect(at(21.9, e).stage).toBe('fresh');
    expect(at(22, e).stage).toBe('asleep');
    expect(at(17, e).leaves).toEqual({});
  });
  it('does not stack: two attempts a day apart hold for eight days, not fourteen', () => {
    expect(at(30, [ev('attempt', 10), ev('attempt', 11)]).quietDays).toBe(30 - 8);
  });
  it('does not wake a sleeping plant', () => {
    expect(at(17, [ev('attempt', 16)]).stage).toBe('asleep');
  });
  it('is forgotten once people talk', () => {
    expect(at(8, [ev('attempt', 1), ev('conversation', 2)]).quietDays).toBe(6);
  });
});

describe('growth and flowers', () => {
  it('gives one leaf for a voice note and three for a conversation or meeting', () => {
    const sum = (k: Kind) => Object.values(at(1, [ev(k, 0)]).leaves).reduce((a, b) => a + b, 0);
    expect([sum('attempt'), sum('voice'), sum('conversation'), sum('meeting')]).toEqual([0, 1, 3, 3]);
  });
  it('opens a bud after 48 hours with one colour', () => {
    const e = [ev('conversation', 0)];
    expect(at(1.9, e).flowers[0]!.open).toBe(false);
    expect(at(2, e).flowers[0]).toMatchObject({ open: true, members: ['a'] });
  });
  it('opens at once in two colours when confirmed', () => {
    expect(at(0.2, [ev('conversation', 0, 0.1)]).flowers[0]).toMatchObject({ open: true, members: ['a', 'b'] });
  });
  it('marks a meeting flower as special', () => {
    expect(at(0, [ev('meeting', 0)]).flowers[0]!.special).toBe(true);
  });
});

describe('recovery', () => {
  const first = ev('conversation', 0, 0);
  it('closes flowers while dry but keeps every one', () => {
    const s = at(40, [first]);
    expect(s).toMatchObject({ stage: 'dry', flowersShown: false });
    expect(s.flowers).toHaveLength(1);
  });
  it('one conversation wakes it, and flowers wait for a second on a later day', () => {
    const wake = ev('conversation', 40);
    expect(at(40.1, [first, wake])).toMatchObject({ stage: 'fresh', flowersShown: false, mood: 'hopeful' });
    expect(at(40.3, [first, wake, ev('meeting', 40.2)]).flowersShown).toBe(false);
    expect(at(41.1, [first, wake, ev('conversation', 41)])).toMatchObject({ stage: 'fresh', flowersShown: true });
  });
});

describe('pausing', () => {
  it('stops the clock when an established circle has fewer than two active', () => {
    const active = [{ from: T0, to: Infinity }, { from: T0, to: T0 + 5 * DAY }];
    expect(at(100, [], active)).toMatchObject({ quietDays: 5, stage: 'fresh', frozen: true });
  });
  it('carries on after a return', () => {
    const active = [{ from: T0, to: Infinity }, { from: T0, to: T0 + 5 * DAY }, { from: T0 + 50 * DAY, to: Infinity }];
    expect(at(60, [], active).quietDays).toBe(15);
  });
  it('does not freeze for someone growing a plant alone', () => {
    expect(at(15, [], [{ from: T0, to: Infinity }]).stage).toBe('asleep');
  });
  it('one pause in a family of three changes nothing', () => {
    expect(frozenSpans([...both, { from: T0, to: T0 + DAY }], T0 + 9 * DAY)).toEqual([]);
  });
  it('counts time held and frozen together only once', () => {
    const active = [{ from: T0, to: Infinity }, { from: T0, to: T0 + 4 * DAY }, { from: T0 + 6 * DAY, to: Infinity }];
    expect(at(20, [ev('attempt', 3)], active).quietDays).toBe(20 - HOLD / DAY);
  });
});
