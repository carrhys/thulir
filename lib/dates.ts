/** Birthdays, anniversaries and other yearly days. Pure functions. */
import { DAY } from './plant';
import type { Line } from './moods';
import { say, translate, type Key, type Lang } from './words';

export type DateKind = 'birthday' | 'anniversary' | 'other';
export interface SpecialDay {
  kind: DateKind;
  /** Whose day it is, or the name of the day itself for `other`. */
  who: string;
  month: number;
  day: number;
  year: number | null;
}
const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);
const leap = (y: number) => new Date(utc(y, 2, 29)).getUTCMonth() === 1;

/** February 29 counts, and is kept on the 28th in other years. */
export const isRealDay = (month: number, day: number, year: number | null) =>
  Number.isInteger(month) && Number.isInteger(day) && month >= 1 && month <= 12 && day >= 1 &&
  new Date(utc(year ?? 2024, month, day)).getUTCDate() === day;

/** The next time it comes round, counting today. `today` is YYYY-MM-DD. */
export function nextTime(d: Pick<SpecialDay, 'month' | 'day' | 'year'>, today: string) {
  const now = Date.parse(`${today}T00:00:00Z`);
  const on = (y: number) => utc(y, d.month, d.month === 2 && d.day === 29 && !leap(y) ? 28 : d.day);
  let year = Number(today.slice(0, 4));
  if (on(year) < now) year++;
  const years = d.year === null ? null : year - d.year;
  return { on: new Date(on(year)).toISOString().slice(0, 10), inDays: Math.round((on(year) - now) / DAY), years: years && years > 0 ? years : null };
}

export const nameOfDay = (d: Pick<SpecialDay, 'kind' | 'who'>) =>
  d.kind === 'birthday' ? `${d.who}’s birthday` : d.kind === 'anniversary' ? `${d.who}’s anniversary` : d.who;

export type When = 'week' | 'eve' | 'today';
export const whenFor = (inDays: number): When | null => (inDays === 7 ? 'week' : inDays === 1 ? 'eve' : inDays === 0 ? 'today' : null);

/** The person whose birthday it is hears only on the day itself. Without `names`, nothing says whose day it is, because a locked phone shows this to anyone. */
export function dateLine(d: Pick<SpecialDay, 'kind' | 'who'>, when: When, theirs: boolean, names: boolean, lang: Lang = 'en'): Line | null {
  const line = (title: Key, mark: string, body: Key, name = ''): Line => ({ title: `${say(lang, title, { name })} ${mark}`, body: say(lang, body) });
  if (theirs) {
    if (when !== 'today') return null;
    return line(names ? 'Happy birthday, {name}' : 'Happy birthday', '🎂', 'From me and the whole pot. I put on my best leaves.', d.who);
  }
  if (!names) {
    const what = d.kind === 'birthday' ? 'A birthday' : d.kind === 'anniversary' ? 'An anniversary' : 'A special day';
    if (when === 'week') return line(`${what} is in a week`, '📅', 'Open Thulir to see whose. Plenty of time to plan.');
    if (when === 'eve') return line(`${what} is tomorrow`, '🎁', 'Keep five minutes free to call. Open Thulir to see who.');
    return line(`${what} is today`, '🎉', 'Open Thulir, then call before everyone else does.');
  }
  // A day someone named themselves stays exactly as they typed it.
  const name = d.kind === 'other' ? d.who : translate(lang, nameOfDay(d));
  if (when === 'week') return line('{name} is in a week', '📅', 'Plenty of time to plan something. I will be checking.', name);
  if (when === 'eve') return line('{name} is tomorrow', '🎁', 'Keep five minutes free to call. I’ll wear my good flowers.', name);
  return line('Today is {name}', '🎉', 'Call before everyone else does. I want us to be first.', name);
}
