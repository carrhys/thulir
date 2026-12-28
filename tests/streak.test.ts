import { describe, expect, it } from 'vitest';
import { dateLine, isRealDay, nextTime } from '@/lib/dates';
import { lineFor, stepFor } from '@/lib/moods';
import { DAY, type Kind } from '@/lib/plant';
import { readStreak } from '@/lib/streak';

const T0 = Date.UTC(2026, 0, 5, 6);
const on = (n: number) => new Date(T0 + n * DAY).toISOString().slice(0, 10);
const ev = (kind: Kind, n: number) => ({ kind, at: T0 + n * DAY, day: on(n) });
const at = (n: number, events: ReturnType<typeof ev>[], frozen: { from: number; to: number }[] = [], rhythm: 'daily' | 'weekly' | 'monthly' = 'weekly') =>
  readStreak({ plantedAt: T0, rhythm, timeZone: 'UTC', events, frozen, now: T0 + n * DAY });
const talk = (n: number) => ev('conversation', n);

describe('streaks', () => {
  it('counts rounds, not talks', () => {
    expect(at(6, [talk(0), talk(1), talk(6)])).toMatchObject({ count: 1, safe: true, daysLeft: 0 });
    expect(at(7, [talk(6), talk(7)])).toMatchObject({ count: 2, best: 2 });
  });
  it('is not over until the round is', () => {
    const past = [talk(1), talk(8)];
    expect(at(20, past)).toMatchObject({ count: 2, safe: false, daysLeft: 0, lastDay: on(20) });
    expect(at(21, past)).toMatchObject({ count: 0, best: 2, daysLeft: 6 });
  });
  it('trying, or resting, keeps a streak without adding to it', () => {
    expect(at(22, [talk(1), ev('attempt', 9), talk(15), ev('voice', 22)])).toMatchObject({ count: 2, held: true });
    expect(at(22, [talk(1), talk(15)])).toMatchObject({ count: 1 });
    expect(at(22, [talk(1), talk(15)], [{ from: T0 + 8 * DAY, to: T0 + 13 * DAY }])).toMatchObject({ count: 2 });
  });
  it('remembers the best streak', () => {
    expect(at(60, [talk(0), talk(7), talk(14), talk(50)])).toMatchObject({ count: 1, best: 3 });
  });
  it('counts days on a daily plant, and a try keeps the streak', () => {
    expect(at(2, [talk(0), talk(1)], [], 'daily')).toMatchObject({ count: 2, safe: false, daysLeft: 0, lastDay: on(2) });
    expect(at(3, [talk(0), ev('attempt', 1), talk(2), talk(3), talk(3)], [], 'daily')).toMatchObject({ count: 3, safe: true });
    expect(at(3, [talk(0), talk(1)], [], 'daily')).toMatchObject({ count: 0, best: 2 });
  });
  it('follows a slower rhythm', () => {
    expect(at(45, [talk(2), talk(40)], [], 'monthly')).toMatchObject({ count: 2 });
  });
});

describe('moods', () => {
  it('climbs from hello to drama, sleeps, and says goodbye', () => {
    const steps = [6, 7, 9, 11, 13, 15, 22, 36].map((d) => stepFor('weekly', d, true));
    expect(steps).toEqual([null, 'hello', 'sad', 'angry', 'dramatic', 'asleep', 'faded', 'goodbye']);
    for (const r of ['fortnightly', 'monthly'] as const)
      expect(new Set(Array.from({ length: 200 }, (_, d) => stepFor(r, d, true))).size).toBe(8);
  });
  it('goes through every mood on a daily plant too', () => {
    expect([1, 2, 3, 4, 5, 6, 10, 18].map((d) => stepFor('daily', d, true))).toEqual([null, 'hello', 'sad', 'angry', 'dramatic', 'asleep', 'faded', 'goodbye']);
  });
  it('with drama off, speaks on two days only', () => {
    expect(Array.from({ length: 60 }, (_, d) => stepFor('weekly', d, false)).filter(Boolean)).toHaveLength(2);
  });
  it('keeps its line through one quiet spell', () => {
    expect(lineFor('sad', 'a', true, 'ta')).toEqual(lineFor('sad', 'a', true, 'ta'));
    expect(lineFor('sad', 'a', false, 'en').body).toBe('A good day to say hello.');
  });
});

describe('special days', () => {
  it('finds the next time, across new year and on leap days', () => {
    expect(nextTime({ month: 1, day: 2, year: 1960 }, '2026-12-27')).toEqual({ on: '2027-01-02', inDays: 6, years: 67 });
    expect(nextTime({ month: 12, day: 27, year: null }, '2026-12-27')).toMatchObject({ inDays: 0, years: null });
    expect(nextTime({ month: 2, day: 29, year: 2000 }, '2027-02-01')).toMatchObject({ on: '2027-02-28' });
    expect(nextTime({ month: 2, day: 29, year: 2000 }, '2028-02-01')).toMatchObject({ on: '2028-02-29' });
  });
  it('refuses days that do not exist', () => {
    expect(isRealDay(2, 30, null)).toBe(false);
    expect(isRealDay(2, 29, 2001)).toBe(false);
    expect(isRealDay(2, 29, null)).toBe(true);
  });
  it('does not remind anyone to call themselves', () => {
    const d = { kind: 'birthday', who: 'Appa' } as const;
    expect(dateLine(d, 'eve', true, true)).toBeNull();
    expect(dateLine(d, 'today', true, true)!.title).toMatch(/Happy birthday, Appa/);
  });
  it('names nobody on a locked phone until that is allowed', () => {
    for (const kind of ['birthday', 'anniversary', 'other'] as const)
      for (const when of ['week', 'eve', 'today'] as const)
        for (const mine of [true, false]) expect(JSON.stringify(dateLine({ kind, who: 'Appa' }, when, mine, false))).not.toContain('Appa');
  });
});
