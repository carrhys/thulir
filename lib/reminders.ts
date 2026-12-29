import { randomBytes } from 'node:crypto';
import { isPlace, type Place } from './places';
import type { Db, Queryable } from './db';
import { dateLine, isRealDay, nameOfDay, nextTime, whenFor, type DateKind } from './dates';
import { UserError } from './errors';
import { faceOf, lineFor, stepFor, streakLine, type Line, type Step, type Tongue } from './moods';
import { localDay, type Mood } from './plant';
import { sendTo, type Message, type Subscription } from './push';
import type { Lang } from './words';
import { cleanText, open, spend, stateOf, type MemberRow, type PlantRow } from './service';

const MAX_DATES = 40;
const TESTS_A_DAY = 30;

/* ---------- Special days ---------- */

export interface DateRow {
  id: string;
  kind: DateKind;
  who: string;
  member_id: string | null;
  month: number;
  day: number;
  year: number | null;
}

/** A member's own name for themselves wins over the one typed with the date. */
export const datesOf = (q: Queryable, plantId: string) =>
  q.query<DateRow>(
    `select d.id, d.kind, coalesce(m.name, d.who) as who, d.member_id, d.month, d.day, d.year
     from dates d left join members m on m.id = d.member_id where d.plant_id = $1`, [plantId]);

export const upcoming = (rows: DateRow[], today: string, me: string) =>
  rows
    .map((d) => ({ id: d.id, kind: d.kind, name: nameOfDay(d), about: d.member_id, mine: d.member_id === me, ...nextTime(d, today) }))
    .sort((a, b) => a.inDays - b.inDays);

export async function addDate(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  if (!['birthday', 'anniversary', 'other'].includes(body.kind as string)) throw new UserError('Choose what kind of day it is.');
  const kind = body.kind as DateKind;
  const [month, day] = [Number(body.month), Number(body.day)];
  const year = body.year === undefined || body.year === null || body.year === '' ? null : Number(body.year);
  if (year !== null && !(Number.isInteger(year) && year >= 1900 && year <= new Date().getUTCFullYear()))
    throw new UserError('Enter the year with four digits, or leave it empty.');
  if (!isRealDay(month, day, year)) throw new UserError('That day is not in the calendar. Check the day and month.');
  return db.tx(async (q) => {
    const { me } = await open(q, plantId, device, true);
    let who: string;
    let member: string | null = null;
    if (kind === 'birthday' && body.memberId) {
      const m = (await q.query<MemberRow>(`select * from members where id = $1 and plant_id = $2 and status <> 'left'`, [body.memberId, plantId]))[0];
      if (!m) throw new UserError('Choose whose birthday it is.');
      who = m.name!;
      member = m.id;
      await q.query(`delete from dates where member_id = $1 and kind = 'birthday'`, [m.id]);
    } else who = cleanText(body.who, kind === 'other' ? 'what the day is' : 'whose day it is', 40);
    const { n } = (await q.query<{ n: number }>('select count(*)::int as n from dates where plant_id = $1', [plantId]))[0]!;
    if (n >= MAX_DATES) throw new UserError('That is as many days as one plant can remember. Remove one first.');
    await q.query('insert into dates values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [
      randomBytes(12).toString('base64url'), plantId, kind, who, member, month, day, year, me.id, Date.now()]);
    return { ok: true };
  });
}

export async function removeDate(db: Db, device: string, plantId: string, dateId: string) {
  await open(db, plantId, device);
  await db.query('delete from dates where id = $1 and plant_id = $2', [dateId, plantId]);
  return { ok: true };
}

/* ---------- The plant's manners ---------- */

export interface Prefs {
  /** Off unless the person asks for it. */
  drama: boolean;
  tongue: Tongue;
  /** Where this person keeps the plant on their own screen. */
  place: Place;
  /** Whether reminders on this person's phone may show names while it is locked. */
  names: boolean;
}
export const prefsOf = async (q: Queryable, memberId: string): Promise<Prefs> =>
  (await q.query<Prefs>('select drama, tongue, names, place from prefs where member_id = $1', [memberId]))[0] ?? { drama: false, tongue: 'ta', names: false, place: 'home' };

export async function setPrefs(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  const { me } = await open(db, plantId, device);
  const old = await prefsOf(db, me.id);
  const flag = (v: unknown, was: boolean) => (typeof v === 'boolean' ? v : was);
  await db.query(
    `insert into prefs (member_id, drama, tongue, names, place) values ($1,$2,$3,$4,$5) on conflict (member_id)
     do update set drama = excluded.drama, tongue = excluded.tongue, names = excluded.names, place = excluded.place`,
    [me.id, flag(body.drama, old.drama), body.tongue === 'ta' || body.tongue === 'en' ? body.tongue : old.tongue, flag(body.names, old.names), isPlace(body.place) ? body.place : old.place]);
  return { ok: true };
}

/* ---------- Sending ---------- */

const face = (m: Mood | 'party') => `/faces/${m}.png`;
interface Due {
  /** In the language of each phone it goes to. */
  line: (lang: Lang) => Line;
  key: string;
  nudge: boolean;
  icon: string;
}

/** Everything one member could be told about one plant now. Nudges come most pressing first. */
async function due(q: Queryable, plant: PlantRow, me: MemberRow, now: number, today: string, sentBefore: (key: string) => boolean): Promise<Due[]> {
  const { state, streak, pauses } = await stateOf(q, plant, now);
  // A pause stops everything the plant would say to this person.
  if (pauses.some((p) => p.member_id === me.id && p.to_at === null)) return [];
  const { drama, names } = await prefsOf(q, me.id);
  const out: Due[] = [];
  for (const d of await datesOf(q, plant.id)) {
    const { on, inDays } = nextTime(d, today);
    const when = whenFor(inDays);
    if (!when) continue;
    const line = (lang: Lang) => dateLine(d, when, d.kind === 'birthday' && d.member_id === me.id, names, lang);
    if (line('en')) out.push({ line: (lang) => line(lang)!, key: `date:${d.id}:${on}:${when}`, nudge: false, icon: face(when === 'today' ? 'party' : 'cheerful') });
  }
  if (state.frozen || state.held) return out;
  if (streak.count >= 2 && !streak.safe && !streak.held && streak.daysLeft === 0)
    out.push({ line: (lang) => streakLine(streak.count, plant.rhythm, drama, lang), key: `streak:${plant.id}:${streak.lastDay}`, nudge: true, icon: face(drama ? 'dramatic' : 'hopeful') });
  const step = stepFor(plant.rhythm, state.quietDays, drama);
  const spell = `quiet:${plant.id}:${state.since}:`;
  // Saying "I'll stop now" makes sense only to someone who has been hearing from the plant.
  if (step && (step !== 'goodbye' || sentBefore(spell)))
    out.push({
      line: (lang) => lineFor(step, spell, drama, lang),
      key: spell + (drama ? step : `gentle${state.quietDays}`), nudge: true, icon: face(drama ? faceOf(step) : 'hopeful'),
    });
  return out;
}

/** Claims the reminder first, so two overlapping runs cannot both send it. */
async function deliver(q: Queryable, subs: Subscription[], plantId: string, d: Due, day: string): Promise<boolean> {
  const mine = await q.query('insert into pushes values ($1,$2,$3,$4,$5) on conflict do nothing returning key', [
    subs[0]!.device_id, d.key, day, d.nudge, Date.now()]);
  if (!mine.length) return false;
  const message: Omit<Message, 'title' | 'body'> = { icon: d.icon, url: `/p/${plantId}`, tag: d.nudge ? `mood:${plantId}` : d.key };
  const sent = await Promise.all(subs.map((s) => sendTo(q, s, { ...d.line(s.lang), ...message })));
  if (sent.some(Boolean)) return true;
  await q.query('delete from pushes where device_id = $1 and key = $2', [subs[0]!.device_id, d.key]);
  return false;
}

const hourIn = (at: number, timeZone: string) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(at));

const seats = (q: Queryable, where: string, param: unknown) =>
  q.query<MemberRow>(
    `select m.* from members m join plants p on p.id = m.plant_id where m.status = 'active' and m.device_id is not null and ${where} order by p.planted_at`, [param]);
const history = async (q: Queryable, device: string) => {
  const rows = await q.query<{ key: string; day: string; nudge: boolean }>('select key, day, nudge from pushes where device_id = $1', [device]);
  return { rows, before: (prefix: string) => rows.some((r) => r.key.startsWith(prefix)) };
};

/**
 * Runs every hour. Each phone hears in its own time zone: special days from eight in
 * the morning, everything else from six to nine in the evening, and at most one nudge
 * a day however many plants it has.
 */
export async function runReminders(db: Queryable, now = Date.now()): Promise<number> {
  const phones = new Map<string, Subscription[]>();
  for (const s of await db.query<Subscription>('select * from push_subs order by created_at desc')) phones.set(s.device_id, [...(phones.get(s.device_id) ?? []), s]);
  let sent = 0;
  for (const [device, subs] of phones) {
    try {
      const zone = subs[0]!.time_zone;
      const [hour, today] = [hourIn(now, zone), localDay(now, zone)];
      if (hour < 8 || hour > 20) continue;
      const evening = hour >= 18;
      const past = await history(db, device);
      let nudged = past.rows.some((r) => r.nudge && r.day === today);
      // Demo and sample plants speak only when their clock is moved by hand.
      for (const me of await seats(db, 'not p.demo and not p.sample and m.device_id = $1', device)) {
        const plant = (await db.query<PlantRow>('select * from plants where id = $1', [me.plant_id]))[0]!;
        for (const d of await due(db, plant, me, now, today, past.before)) {
          if (past.rows.some((r) => r.key === d.key)) continue;
          if (d.nudge ? nudged || !evening : !evening && !d.key.endsWith(':today')) continue;
          if (!(await deliver(db, subs, plant.id, d, today))) continue;
          sent++;
          nudged ||= d.nudge;
        }
      }
    } catch (e) {
      console.error('Reminders for one phone failed.', e);
    }
  }
  await db.query('delete from pushes where at < $1', [now - 400 * 86_400_000]);
  // Nobody can play the recording in an invitation that no longer works.
  await db.query('update invites set voice = null, voice_type = null where voice is not null and (revoked or expires_at < $1)', [now]);
  return sent;
}

/** After a demo plant's clock moves, its members hear at once what they would have heard that evening. */
export async function remindDemo(db: Queryable, plantId: string): Promise<void> {
  try {
    const plant = (await db.query<PlantRow>('select * from plants where id = $1 and demo', [plantId]))[0];
    if (!plant) return;
    const now = Date.now() + plant.demo_offset;
    const today = localDay(now, plant.time_zone);
    for (const me of await seats(db, 'p.id = $1', plantId)) {
      const subs = await db.query<Subscription>('select * from push_subs where device_id = $1', [me.device_id]);
      if (!subs.length) continue;
      const past = await history(db, me.device_id!);
      const list = await due(db, plant, me, now, today, past.before);
      for (const d of [...list.filter((x) => !x.nudge), ...list.filter((x) => x.nudge).slice(0, 1)]) await deliver(db, subs, plantId, d, today);
    }
  } catch (e) {
    console.error(e);
  }
}

const SAMPLES: Step[] = ['hello', 'sad', 'angry', 'dramatic'];
/** Lets someone hear the plant in a chosen mood on their own phone. */
export async function tryMood(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  await open(db, plantId, device);
  if (!SAMPLES.includes(body.step as Step)) throw new UserError('Choose a mood.');
  const step = body.step as Step;
  await spend(db, `push:${device}`, TESTS_A_DAY, 'The plant has done enough acting for today. Try again tomorrow.');
  const subs = await db.query<Subscription>('select * from push_subs where device_id = $1', [device]);
  const seed = randomBytes(4).toString('hex');
  const sent = await Promise.all(subs.map((s) => sendTo(db, s, { ...lineFor(step, seed, true, s.lang), icon: face(faceOf(step)), url: `/p/${plantId}`, tag: `mood:${plantId}` })));
  if (!sent.some(Boolean)) throw new UserError('It did not reach this phone. Turn reminders off and on again.', 409);
  return { ok: true };
}
