import type { Db, Queryable } from './db';
import { UserError } from './errors';
import { DAY } from './plant';
import { cleanText, id, one, open, spend, type MemberRow } from './service';

/**
 * Thank you, sorry and small gifts. Each is seen only by the person it is for.
 * It earns no leaves, and the sender is never told whether it was opened.
 */
export const GESTURES = ['thanks', 'sorry', 'coffee', 'jasmine', 'mango', 'laddu'] as const;
export type Gesture = (typeof GESTURES)[number];

const A_DAY = 10;
/** One that nobody opens goes after a month. */
const KEPT = 30 * DAY;
/** Once seen, it stays by the pot this long. A sorry waits longer, so there is time to answer. */
const AFTER_SEEN = `case when kind = 'sorry' then ${7 * DAY}::double precision else ${DAY}::double precision end`;

export async function sendGesture(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  if (!GESTURES.includes(body.kind as Gesture)) throw new UserError('Choose what to leave.');
  const words = typeof body.words === 'string' && body.words.trim() ? cleanText(body.words, 'your words', 140) : null;
  return db.tx(async (q) => {
    const { me } = await open(q, plantId, device, true);
    const to = await one<MemberRow>(q, `select * from members where id = $1 and plant_id = $2 and status <> 'left'`, [body.toId, plantId]);
    if (!to || to.id === me.id) throw new UserError('Choose who it is for.');
    if (to.status !== 'active') throw new UserError(`${to.name} has not joined yet. Send the seed first.`, 409);
    if (!to.device_id) throw new UserError(`${to.name} is part of the sample, so nobody would see it.`, 409);
    await spend(q, `gesture:${device}`, A_DAY, 'That is enough for today. How about a call?');
    const now = Date.now();
    await q.query('delete from gestures where created_at < $1', [now - KEPT]);
    await q.query('insert into gestures values ($1,$2,$3,$4,$5,$6,$7,null)', [id(), plantId, me.id, to.id, body.kind, words, now]);
    return { ok: true };
  });
}

/** What is waiting for this person, newest first. */
export const gesturesFor = (q: Queryable, me: string, now = Date.now()) =>
  q.query<{ id: string; kind: Gesture; from: string; words: string | null; seen: boolean }>(
    `select id, kind, from_member as from, words, seen_at is not null as seen from gestures
     where to_member = $1 and created_at > $2 and (seen_at is null or seen_at + ${AFTER_SEEN} > $3)
     order by created_at desc limit 6`, [me, now - KEPT, now]);

export async function seeGesture(db: Db, device: string, plantId: string, gestureId: string) {
  const { me } = await open(db, plantId, device);
  await db.query('update gestures set seen_at = coalesce(seen_at, $3) where id = $1 and to_member = $2', [gestureId, me.id, Date.now()]);
  return { ok: true };
}

export async function putAway(db: Db, device: string, plantId: string, gestureId: string) {
  const { me } = await open(db, plantId, device);
  await db.query('delete from gestures where id = $1 and to_member = $2', [gestureId, me.id]);
  return { ok: true };
}
