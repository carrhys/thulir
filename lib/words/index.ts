/**
 * Every word the app shows, in each language it speaks. The English sentence is the key, so
 * the screens stay readable: t('Accept the seed').
 *
 * To add wording: put the English with its other languages in the file for that part of the
 * app, or in a new file listed in PARTS, then use t() from useWords().
 * To add a language: add it to LANGS. The type checker then points at every line still missing.
 *
 * The plant's own spoken lines are recordings and live in lib/moods.ts.
 */
import { errors } from './errors';
import { firstWeek } from './firstweek';
import { guide } from './guide';
import { invitation } from './invitation';
import { letters } from './letters';
import { linking } from './linking';
import { made } from './made';
import { notices } from './notices';
import { onboarding } from './onboarding';
import { plant } from './plant';
import { reaching } from './reaching';
import { reminders } from './reminders';
import { standIns } from './standin';
import { telling } from './telling';

/** Languages the screens can be read in. `own` is the name in its own script. */
export const LANGS = [
  { code: 'en', own: 'English', locale: 'en-IN' },
  { code: 'ta', own: 'தமிழ்', locale: 'ta-IN' },
  { code: 'hi', own: 'हिन्दी', locale: 'hi-IN' },
] as const;
export type Lang = (typeof LANGS)[number]['code'];
export type Words = Record<string, Record<Exclude<Lang, 'en'>, string>>;

export const PARTS = { ...invitation, ...onboarding, ...firstWeek, ...guide, ...plant, ...reaching, ...telling, ...letters, ...reminders, ...notices, ...linking, ...made, ...errors, ...standIns };
export type Key = keyof typeof PARTS;
export type Vars = Record<string, string | number>;

export const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v);
export const localeOf = (lang: Lang) => LANGS.find((l) => l.code === lang)!.locale;

/** The first language we speak, other than English, that the phone lists. Indian phones often list English first. */
export function firstLang(phone: readonly string[]): Lang {
  const codes = phone.map((l) => l.toLowerCase().split('-')[0]);
  return (codes.find((c) => c !== 'en' && isLang(c)) as Lang | undefined) ?? 'en';
}

const fill = (s: string, vars: Vars) => s.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));

export const say = (lang: Lang, key: Key, vars: Vars = {}): string =>
  fill(lang === 'en' ? key : (PARTS as Words)[key]![lang], vars);

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Messages with a name or number inside, turned into something that can recognise them. */
const patterns = (from: Words) => Object.keys(from).filter((k) => k.includes('{')).map((key) => {
  const names = [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
  return { key: key as Key, names, shape: new RegExp(`^${escaped(key).replace(/\\\{\w+\\\}/g, '(.+?)')}$`) };
});
type Pattern = ReturnType<typeof patterns>[number];
const PATTERNS = patterns({ ...errors, ...made });
const STAND_INS = patterns(standIns);

function matched(lang: Lang, message: string, from: Pattern[]): string {
  for (const p of from) {
    const m = p.shape.exec(message);
    if (m) return say(lang, p.key, Object.fromEntries(p.names.map((n, i) => [n, m[i + 1]!])));
  }
  return message;
}

/** For sentences that arrive in English from the server. One we do not know is shown as it came. */
export function translate(lang: Lang, message: string): string {
  if (lang === 'en' || !message) return message;
  if (Object.hasOwn(PARTS, message)) return say(lang, message as Key);
  return matched(lang, message, PATTERNS);
}

/** A question to ask someone. Only our own stand-ins are translated: the rest are in the words of a note, or of the person who changed them. */
export function questionIn(lang: Lang, question: string): string {
  if (lang === 'en') return question;
  return Object.hasOwn(standIns, question) ? say(lang, question as Key) : matched(lang, question, STAND_INS);
}
