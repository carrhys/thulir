import { createHash, randomBytes } from 'node:crypto';
import type { Db, Queryable } from './db';
import { COLOURS } from './colours';
import { UserError } from './errors';
import {
  DAY,
  LEAVES,
  frozenSpans,
  isTalk,
  localDay,
  readPlant,
  schedule,
  type Kind,
  type PlantEvent,
  RHYTHMS,
  MOST_MORE,
  type Rhythm,
  type Span,
  type Stage,
} from './plant';
import { offsetOf } from './clock';
import { gesturesFor } from './gestures';
import { datesOf, prefsOf, upcoming } from './reminders';
import { faceOf, sayNow, stepFor } from './moods';
import { SAMPLE_LETTER, SAMPLE_STORY } from './samples';
import { storiesFor } from './stories';
import { readStreak } from './streak';
import * as sarvam from './sarvam';
import { guessLanguage } from './languages';
import { isLang, questionIn } from './words';

const INVITE_DAYS = 7;
const MAX_FAMILY = 8;
const MAX_AUDIO = 1_500_000;
const VOICE_DAYS = 30;
const VOICES_PER_DEVICE = 10;
/** Keeps recordings well inside the free database's space. */
const VOICE_SPACE = 250_000_000;
const INVITE_VOICES_PER_DEVICE = 20;
const INVITE_VOICE_SPACE = 50_000_000;
const AI_CALLS_PER_DEVICE = 60;
const AI_CALLS_TOTAL = 1500;

export interface PlantRow {
  id: string;
  name: string;
  circle: 'pair' | 'family';
  rhythm: Rhythm;
  /** When a fresh plant last changed rhythm. */
  rhythm_at: number | null;
  /** The longest streak under earlier rhythms, so that changing rhythm never takes a reward away. */
  earned: number;
  time_zone: string;
  planted_at: number;
  demo: boolean;
  sample: boolean;
  demo_offset: number;
}
export interface MemberRow {
  id: string;
  plant_id: string;
  device_id: string | null;
  pending_device_id: string | null;
  pending_name: string | null;
  name: string | null;
  colour: string;
  /** invited: no device yet. active: joined. left: gone, name erased. */
  status: 'invited' | 'active' | 'left';
  joined_at: number | null;
  left_at: number | null;
  seq: number;
  time_zone: string | null;
  share_time: boolean;
}
interface EventRow {
  id: string;
  kind: Kind;
  day: string;
  at: number;
  by_member: string;
  with_member: string;
  confirmed_at: number | null;
  more: number;
}
interface NoteRow {
  id: string;
  plant_id: string;
  member_id: string;
  device_id: string;
  about_member: string | null;
  transcript: string;
  language: string;
  follow_up: string | null;
  answer: string | null;
  question: string | null;
  source_words: string | null;
  kind: string | null;
  status: 'follow_up' | 'suggested' | 'used' | 'dismissed';
  shared: boolean;
  sample: boolean;
  created_at: number;
}

export const id = () => randomBytes(12).toString('base64url');
const secret = () => randomBytes(24).toString('base64url');
export const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export const one = async <T>(q: Queryable, sql: string, params: unknown[] = []) => (await q.query<T>(sql, params))[0] ?? null;

export function cleanText(value: unknown, what: string, max: number): string {
  const s = typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  // Invisible characters alone would leave a name nobody can see. Inside Indian words they are needed.
  if (!/[^\p{C}\p{Z}]/u.test(s)) throw new UserError(`Enter ${what}.`);
  if (s.length > max) throw new UserError(`Keep ${what} under ${max} characters.`);
  return s;
}
/** The same, for a page where the lines matter. */
export function cleanPage(value: unknown, what: string, max: number): string {
  const s = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n') : value;
  if (typeof s === 'string') cleanText(s, what, max);
  else throw new UserError(`Enter ${what}.`);
  return s.normalize('NFC').trim();
}
const oneOf = <T extends string>(value: unknown, options: readonly T[], what: string): T => {
  if (!options.includes(value as T)) throw new UserError(`Choose ${what}.`);
  return value as T;
};
const realZone = (value: unknown): string | null => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: String(value) });
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
};
const zone = (value: unknown): string => realZone(value) ?? 'Asia/Kolkata';

/* ---------- Devices ---------- */

export async function deviceFor(db: Queryable, token: string | undefined): Promise<string | null> {
  if (!token) return null;
  // One person's browsers can share a device: the first by its own token, the rest by theirs (lib/link.ts).
  return (await one<{ id: string }>(
    db, 'select id from devices where token_hash = $1 union all select device_id from device_tokens where token_hash = $1', [hash(token)]))?.id ?? null;
}
export async function newDevice(db: Queryable): Promise<{ id: string; token: string }> {
  const d = { id: id(), token: secret() };
  await db.query('insert into devices values ($1, $2, $3)', [d.id, hash(d.token), Date.now()]);
  return d;
}

/* ---------- Access ---------- */

export async function open(q: Queryable, plantId: string, device: string | null, lock = false) {
  const plant = await one<PlantRow>(q, `select * from plants where id = $1 ${lock ? 'for update' : ''}`, [plantId]);
  const me =
    plant && device
      ? await one<MemberRow>(q, `select * from members where plant_id = $1 and device_id = $2 and status = 'active'`, [
          plantId,
          device,
        ])
      : null;
  // The same answer whether the plant is missing or private.
  if (!plant || !me) throw new UserError('This plant is not on this device.', 404);
  return { plant, me, now: Date.now() + plant.demo_offset };
}
export const membersOf = (q: Queryable, plantId: string) =>
  q.query<MemberRow>('select * from members where plant_id = $1 order by seq', [plantId]);

async function freeColour(q: Queryable, plantId: string, wanted?: unknown, except?: string): Promise<string> {
  const used = (await membersOf(q, plantId)).filter((m) => m.status !== 'left' && m.id !== except).map((m) => m.colour);
  if (typeof wanted === 'string' && COLOURS.some((c) => c.id === wanted) && !used.includes(wanted)) return wanted;
  const free = COLOURS.find((c) => !used.includes(c.id));
  if (!free) throw new UserError('This plant has no free branches.');
  return free.id;
}

/* ---------- Creating and inviting ---------- */

export async function createPlant(db: Db, device: string, body: Record<string, unknown>) {
  const name = cleanText(body.name, 'a name for the plant', 40);
  const myName = cleanText(body.myName, 'your name', 30);
  const theirName = cleanText(body.theirName, 'the name of the person you want to invite', 30);
  const circle = oneOf(body.circle, ['pair', 'family'] as const, 'two people or a family');
  const rhythm = oneOf(body.rhythm, RHYTHMS, 'how often you hope to talk');
  const now = Date.now();
  const plantId = id();
  return db.tx(async (q) => {
    await q.query('insert into plants values ($1,$2,$3,$4,$5,$6,$7,false,0)', [
      plantId, name, circle, rhythm, zone(body.timeZone), now, body.demo === true,
    ]);
    const colour = await freeColour(q, plantId, body.colour);
    await q.query(
      `insert into members (id, plant_id, device_id, name, colour, status, joined_at) values ($1,$2,$3,$4,$5,'active',$6)`,
      [id(), plantId, device, myName, colour, now],
    );
    await q.query(`insert into members (id, plant_id, name, colour, status) values ($1,$2,$3,$4,'invited')`, [
      id(), plantId, theirName, await freeColour(q, plantId),
    ]);
    return { id: plantId };
  });
}

export async function addPerson(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  const name = cleanText(body.name, 'their name', 30);
  return db.tx(async (q) => {
    const { plant } = await open(q, plantId, device, true);
    const here = (await membersOf(q, plantId)).filter((m) => m.status !== 'left');
    if (here.length >= (plant.circle === 'pair' ? 2 : MAX_FAMILY))
      throw new UserError(plant.circle === 'pair' ? 'This plant is for two people.' : 'This plant has no free branches.');
    const memberId = id();
    await q.query(`insert into members (id, plant_id, name, colour, status) values ($1,$2,$3,$4,'invited')`, [
      memberId, plantId, name, await freeColour(q, plantId),
    ]);
    return { memberId };
  });
}

/** Making a new link always cancels the earlier one for the same person. */
export async function createInvite(
  db: Db,
  device: string,
  plantId: string,
  memberId: string,
  voice: { bytes: Uint8Array; type: string } | null,
) {
  if (voice && (!sarvam.isAudioType(voice.type) || voice.bytes.byteLength > MAX_AUDIO))
    throw new UserError('That recording is too long. Keep it under 30 seconds.');
  return db.tx(async (q) => {
    const { me } = await open(q, plantId, device, true);
    const m = await one<MemberRow>(q, 'select * from members where id = $1 and plant_id = $2', [memberId, plantId]);
    if (!m || m.status === 'left' || m.id === me.id) throw new UserError('Choose someone to invite.');
    if (m.device_id) throw new UserError(`${m.name} has already joined.`);
    // The recording goes with the link it was made for.
    await q.query('update invites set revoked = true, voice = null, voice_type = null where member_id = $1 and accepted_at is null', [m.id]);
    if (voice) {
      const { used } = (await one<{ used: number }>(
        q, 'select coalesce(sum(octet_length(voice)), 0)::double precision as used from invites'))!;
      if (used + voice.bytes.byteLength > INVITE_VOICE_SPACE) throw new UserError('Thulir has no room for more voice notes right now. Try again later.', 507);
      await spend(q, `invite:${device}`, INVITE_VOICES_PER_DEVICE, 'That is enough voice notes for today. How about a call?');
    }
    const token = secret();
    await q.query(
      `insert into invites (id, plant_id, member_id, created_by, token_hash, expires_at, voice, voice_type)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id(), plantId, m.id, me.id, hash(token), Date.now() + INVITE_DAYS * DAY,
        voice ? Buffer.from(voice.bytes) : null, voice ? sarvam.cleanAudioType(voice.type) : null],
    );
    return { path: `/s/${token}` };
  });
}

interface InviteRow {
  id: string;
  plant_id: string;
  member_id: string;
  created_by: string;
  expires_at: number;
  accepted_at: number | null;
  accepted_by: string | null;
  revoked: boolean;
}

/** Looking at an invitation never uses it up, so link previews are harmless. */
export async function viewInvite(db: Queryable, device: string | null, token: string) {
  const inv = await one<InviteRow & { has_voice: boolean }>(
    db,
    `select id, plant_id, member_id, created_by, expires_at, accepted_at, accepted_by, revoked,
            voice is not null as has_voice from invites where token_hash = $1`,
    [hash(token)],
  );
  if (!inv) return { state: 'gone' as const };
  const m = await one<MemberRow>(db, 'select * from members where id = $1', [inv.member_id]);
  if (inv.accepted_at !== null) {
    // Only the device that accepted learns anything more.
    if (!device || inv.accepted_by !== device) return { state: 'used' as const };
    if (m?.device_id === device && m.status === 'active') return { state: 'joined' as const, plantId: inv.plant_id };
    if (m?.pending_device_id === device) return { state: 'waiting' as const, from: await nameOf(db, inv.created_by) };
    return { state: 'gone' as const };
  }
  if (inv.revoked || m?.status === 'left') return { state: 'gone' as const };
  if (inv.expires_at < Date.now()) return { state: 'expired' as const };
  const already = device
    ? await one(db, `select 1 from members where plant_id = $1 and device_id = $2 and status = 'active'`, [inv.plant_id, device])
    : null;
  if (already) return { state: 'own' as const, plantId: inv.plant_id };
  const used = (await membersOf(db, inv.plant_id)).filter((x) => x.status !== 'left' && x.id !== m?.id).map((x) => x.colour);
  return {
    state: 'open' as const,
    from: await nameOf(db, inv.created_by),
    to: m?.name ?? '',
    colour: m?.colour ?? COLOURS[0].id,
    takenColours: used,
    hasVoice: inv.has_voice,
  };
}
const nameOf = async (q: Queryable, memberId: string) =>
  (await one<{ name: string | null }>(q, 'select name from members where id = $1', [memberId]))?.name ?? 'Someone';

export async function inviteVoice(db: Queryable, token: string) {
  const row = await one<{ voice: Uint8Array | null; voice_type: string | null }>(
    db,
    'select voice, voice_type from invites where token_hash = $1 and not revoked and accepted_at is null and expires_at > $2',
    [hash(token), Date.now()],
  );
  if (!row?.voice) throw new UserError('This voice note is no longer available.', 404);
  return { bytes: row.voice, type: row.voice_type! };
}

/** One phone holds one place in a plant, whether it has joined or is still waiting to be let in. */
const HAS_SEAT = `select 1 from members where plant_id = $1 and id <> $3 and status <> 'left' and (device_id = $2 or pending_device_id = $2)`;

export async function acceptInvite(db: Db, device: string, token: string, body: Record<string, unknown>) {
  const name = cleanText(body.name, 'your name', 30);
  return db.tx(async (q) => {
    const now = Date.now();
    const look = await one<InviteRow>(q, 'select * from invites where token_hash = $1', [hash(token)]);
    if (look) {
      // Locked like every other change to a plant, so two links opened together are taken one at a time.
      await q.query('select 1 from plants where id = $1 for update', [look.plant_id]);
      const mine = await one(q, HAS_SEAT, [look.plant_id, device, look.member_id]);
      if (mine) throw new UserError('You are already part of this plant. Send the link to the person it is for.', 409);
    }
    // One statement decides who gets the seed, however many people tap at once.
    // The voice note has done its job, so it is removed here too.
    const inv = await one<InviteRow>(
      q,
      `update invites set accepted_at = $2, accepted_by = $3, voice = null, voice_type = null
       where token_hash = $1 and accepted_at is null and not revoked and expires_at > $2 returning *`,
      [hash(token), now, device],
    );
    if (!inv) throw new UserError('This seed has already been used, or its link has expired. Ask for a new one.', 409);
    const colour = await freeColour(q, inv.plant_id, body.colour, inv.member_id);
    await q.query('update members set pending_device_id = $2, pending_name = $3, colour = $4 where id = $1', [
      inv.member_id, device, name, colour,
    ]);
    return { ok: true };
  });
}

export async function answerRequest(db: Db, device: string, plantId: string, memberId: string, yes: boolean) {
  return db.tx(async (q) => {
    const { me, now } = await open(q, plantId, device, true);
    const m = await one<MemberRow>(q, 'select * from members where id = $1 and plant_id = $2', [memberId, plantId]);
    const inv = await one<InviteRow>(
      q,
      'select * from invites where member_id = $1 and accepted_at is not null order by accepted_at desc limit 1',
      [memberId],
    );
    if (!m?.pending_device_id || inv?.created_by !== me.id) throw new UserError('This request has already been answered.', 409);
    // Let in once already, under another name.
    if (yes && (await one(q, `select 1 from members where plant_id = $1 and device_id = $2 and status = 'active'`, [plantId, m.pending_device_id])))
      throw new UserError('This phone is already in the plant. Choose No, then send the link to the person it is for.', 409);
    if (yes)
      await q.query(
        `update members set device_id = pending_device_id, name = pending_name, pending_device_id = null,
         pending_name = null, status = 'active', joined_at = $2 where id = $1`,
        [m.id, now],
      );
    else await q.query('update members set pending_device_id = null, pending_name = null where id = $1', [m.id]);
    return { ok: true };
  });
}

/* ---------- Contact ---------- */

const pairKey = (a: string, b: string) => [a, b].sort().join('+');

export async function logContact(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  const kind = oneOf(body.kind, ['attempt', 'voice', 'conversation', 'meeting'] as const, 'what happened');
  return db.tx(async (q) => {
    const { plant, me, now } = await open(q, plantId, device, true);
    const other = await one<MemberRow>(
      q, `select * from members where id = $1 and plant_id = $2 and status <> 'left'`, [body.withId, plantId]);
    if (!other || other.id === me.id) throw new UserError('Choose who you were in touch with.');
    return record(q, plant, me.id, other.id, kind, now);
  });
}

async function record(q: Queryable, plant: PlantRow, by: string, other: string, kind: Kind, now: number) {
  const day = localDay(now, plant.time_zone);
  const pair = pairKey(by, other);
  const added = await one<EventRow>(
    q,
    `insert into events (id, plant_id, kind, pair, day, at, by_member, with_member) values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (plant_id, pair, kind, day) do nothing returning *`,
    [id(), plant.id, kind, pair, day, now, by, other],
  );
  if (added) return { result: 'grew' as const, kind, eventId: added.id, leaves: LEAVES[kind] };
  const same = (await one<EventRow>(
    q, 'select * from events where plant_id = $1 and pair = $2 and kind = $3 and day = $4', [plant.id, pair, kind, day]))!;
  // The other person logging the same conversation is a confirmation, not a second reward.
  if (isTalk(kind) && same.by_member !== by && same.confirmed_at === null) {
    await q.query('update events set confirmed_at = $2 where id = $1', [same.id, now]);
    return { result: 'confirmed' as const, kind, eventId: same.id, leaves: 0 };
  }
  // Someone who talks all day is never told to come back tomorrow: the day's flower fills out instead.
  if (isTalk(kind) && (await one(q, 'update events set more = more + 1 where id = $1 and more < $2 returning id', [same.id, MOST_MORE])))
    return { result: 'fuller' as const, kind, eventId: same.id, leaves: 0 };
  return { result: 'already' as const, kind, eventId: same.id, leaves: 0 };
}

export async function confirmEvent(db: Db, device: string, plantId: string, eventId: string) {
  return db.tx(async (q) => {
    const { me, now } = await open(q, plantId, device, true);
    const done = await one<EventRow>(
      q,
      `update events set confirmed_at = $4 where id = $1 and plant_id = $2 and with_member = $3 and confirmed_at is null
       and kind in ('conversation','meeting') returning *`,
      [eventId, plantId, me.id, now],
    );
    if (!done) throw new UserError('This one is already confirmed.', 409);
    return { ok: true };
  });
}

export async function answerCheck(db: Db, device: string, plantId: string, eventId: string, body: Record<string, unknown>) {
  const { me } = await open(db, plantId, device);
  const e = await one<EventRow>(
    db, 'select * from events where id = $1 and plant_id = $2 and (by_member = $3 or with_member = $3)', [eventId, plantId, me.id]);
  if (!e) throw new UserError('That conversation is not yours to answer for.', 404);
  const bool = (v: unknown) => (typeof v === 'boolean' ? v : null);
  await db.query(
    `insert into checks values ($1,$2,$3,$4) on conflict (event_id, member_id)
     do update set glad = coalesce(excluded.glad, checks.glad), would_have = coalesce(excluded.would_have, checks.would_have)`,
    [eventId, me.id, bool(body.glad), bool(body.wouldHave)],
  );
  return { ok: true };
}

/* ---------- Notes ---------- */

/** Counts one use against a daily limit. */
export async function spend(db: Queryable, bucket: string, limit: number, full: string) {
  const row = await one<{ count: number }>(
    db,
    `insert into usage values ($1,$2,1) on conflict (bucket, day) do update set count = usage.count + 1 returning count`,
    [bucket, localDay(Date.now(), 'UTC')],
  );
  if (row!.count > limit) throw new UserError(full, 429);
}

export async function spendAiCall(db: Queryable, device: string) {
  if (!sarvam.sarvamIsLive()) return;
  for (const [bucket, limit] of [[device, AI_CALLS_PER_DEVICE], ['all', AI_CALLS_TOTAL]] as const)
    await spend(db, bucket, limit, 'That is enough notes for today. Try again tomorrow.');
}

/** The audio lives in memory for this one request and is never written down. */
export async function transcribeNote(db: Db, device: string, plantId: string, audio: Blob) {
  await open(db, plantId, device);
  if (!sarvam.isAudioType(audio.type)) throw new UserError('This recording type is not supported. Type your note instead.');
  if (audio.size > MAX_AUDIO) throw new UserError('That recording is too long. Keep it to about 20 seconds.');
  await spendAiCall(db, device);
  const out = await sarvam.transcribe(audio);
  if (!out.transcript) throw new UserError('No words came through. Try again a little closer to the phone, or type instead.', 422);
  return out;
}

const showNote = (n: NoteRow) => ({
  id: n.id,
  about: n.about_member,
  transcript: n.transcript,
  followUp: n.follow_up,
  question: n.question,
  sourceWords: n.source_words,
  kind: n.kind,
  status: n.status,
  shared: n.shared,
  sample: n.sample,
});

export async function createNote(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  const { me, now } = await open(db, plantId, device);
  const transcript = cleanText(body.transcript, 'your note', 1000);
  const about = await one<MemberRow>(
    db, `select * from members where id = $1 and plant_id = $2 and status <> 'left' and id <> $3`, [body.aboutId, plantId, me.id]);
  if (!about) throw new UserError('Choose who the note is about.');
  const language = typeof body.language === 'string' && /^[a-z]{2,3}-IN$/.test(body.language) ? body.language : 'en-IN';
  await spendAiCall(db, device);
  const s = await sarvam.suggest({ note: transcript, answer: null, about: about.name! });
  const follow = s.kind === 'follow_up';
  const row = await one<NoteRow>(
    db,
    `insert into notes (id, plant_id, member_id, device_id, about_member, transcript, language, follow_up, question, source_words, kind, status, sample, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning *`,
    [id(), plantId, me.id, device, about.id, transcript, language, follow ? s.question : null, follow ? null : s.question,
      s.sourceWords, follow ? null : s.kind, follow ? 'follow_up' : 'suggested', s.sample, now],
  );
  return showNote(row!);
}

async function myNote(q: Queryable, device: string, noteId: string) {
  const n = await one<NoteRow>(q, 'select * from notes where id = $1 and device_id = $2', [noteId, device]);
  if (!n) throw new UserError('This note is not on this device.', 404);
  await open(q, n.plant_id, device);
  return n;
}

export async function answerFollowUp(db: Db, device: string, noteId: string, body: Record<string, unknown>) {
  const n = await myNote(db, device, noteId);
  if (n.status !== 'follow_up') throw new UserError('This question has already been answered.', 409);
  // Skipping is allowed, and leads to the general question.
  const answer = typeof body.answer === 'string' && body.answer.trim() ? cleanText(body.answer, 'your answer', 500) : '';
  const about = (await one<{ name: string | null }>(db, 'select name from members where id = $1', [n.about_member]))?.name ?? null;
  let s: sarvam.Suggestion;
  if (answer) {
    await spendAiCall(db, device);
    s = await sarvam.suggest({ note: n.transcript, answer, about: about ?? 'them' });
  } else s = { kind: 'general', question: sarvam.generalQuestion(about), sourceWords: null, sample: n.sample };
  const row = await one<NoteRow>(
    db,
    `update notes set answer = $2, question = $3, source_words = $4, kind = $5, status = 'suggested', sample = $6 where id = $1 returning *`,
    [n.id, answer || null, s.question, s.sourceWords, s.kind, s.sample],
  );
  return showNote(row!);
}

export async function updateNote(db: Db, device: string, noteId: string, body: Record<string, unknown>) {
  const n = await myNote(db, device, noteId);
  const question = body.question === undefined ? n.question : cleanText(body.question, 'your question', 300);
  const status = body.status === undefined ? n.status : oneOf(body.status, ['used', 'dismissed'] as const, 'what to do');
  const shared = typeof body.shared === 'boolean' ? body.shared : n.shared;
  const row = await one<NoteRow>(
    db, 'update notes set question = $2, status = $3, shared = $4 where id = $1 returning *', [n.id, question, status, shared]);
  return showNote(row!);
}

export async function deleteNote(db: Db, device: string, noteId: string) {
  const n = await myNote(db, device, noteId);
  await db.query('delete from notes where id = $1', [n.id]);
  return { ok: true };
}

/** A stand-in question is read in the reader's language, and any other as it is written. */
export async function speakNote(db: Db, device: string, noteId: string, body: Record<string, unknown> = {}) {
  const n = await myNote(db, device, noteId);
  if (!n.question) throw new UserError('There is no question to read yet.');
  await spendAiCall(db, device);
  const words = questionIn(isLang(body.lang) ? body.lang : 'en', n.question);
  return sarvam.speak(words, n.kind === 'general' ? guessLanguage(words) : n.language);
}

/* ---------- Voice notes to each other ---------- */

/** Only the sender and the person it is for can play it. It goes after 30 days, or when either deletes it. */
export async function sendVoice(
  db: Db, device: string, plantId: string, toId: string, voice: { bytes: Uint8Array; type: string },
) {
  if (!sarvam.isAudioType(voice.type) || !voice.bytes.byteLength) throw new UserError('This recording could not be read. Record it again.');
  if (voice.bytes.byteLength > MAX_AUDIO) throw new UserError('That recording is too long. Keep it under a minute.');
  // Real time, not a demo plant's moved clock, decides when a recording is deleted.
  const real = Date.now();
  return db.tx(async (q) => {
    const { plant, me, now } = await open(q, plantId, device, true);
    const to = await one<MemberRow>(
      q, `select * from members where id = $1 and plant_id = $2 and status <> 'left'`, [toId, plantId]);
    if (!to || to.id === me.id) throw new UserError('Choose who the voice note is for.');
    if (to.status !== 'active') throw new UserError(`${to.name} has not joined yet. Send the seed first, with your voice in it.`, 409);
    if (!to.device_id) throw new UserError(`${to.name} is part of the sample, so nobody would hear it.`, 409);
    await q.query('delete from voices where expires_at < $1', [real]);
    const { used } = (await one<{ used: number }>(
      q, 'select coalesce(sum(octet_length(audio)), 0)::double precision as used from voices'))!;
    if (used + voice.bytes.byteLength > VOICE_SPACE) throw new UserError('Thulir has no room for more voice notes right now. Try again later.', 507);
    await spend(q, `voice:${device}`, VOICES_PER_DEVICE, 'That is enough voice notes for today. How about a call?');
    await q.query('insert into voices values ($1,$2,$3,$4,$5,$6,$7,$8,null)', [
      id(), plantId, me.id, to.id, Buffer.from(voice.bytes), sarvam.cleanAudioType(voice.type), real, real + VOICE_DAYS * DAY,
    ]);
    // Sending one is staying in touch, with the same once-a-day leaf as before.
    return record(q, plant, me.id, to.id, 'voice', now);
  });
}

async function myVoice(q: Queryable, device: string | null, voiceId: string) {
  const v = await one<{ id: string; to_member: string; me: string }>(
    q,
    `select v.id, v.to_member, m.id as me from voices v join members m on m.id in (v.from_member, v.to_member)
     where v.id = $1 and v.expires_at > $2 and m.device_id = $3 and m.status = 'active'`,
    [voiceId, Date.now(), device],
  );
  if (!v) throw new UserError('This voice note is no longer available.', 404);
  return v;
}

export async function playVoice(db: Queryable, device: string | null, voiceId: string) {
  const v = await myVoice(db, device, voiceId);
  const row = (await one<{ audio: Uint8Array; audio_type: string }>(db, 'select audio, audio_type from voices where id = $1', [v.id]))!;
  return { bytes: row.audio, type: row.audio_type };
}

export async function heardVoice(db: Db, device: string, voiceId: string) {
  const v = await myVoice(db, device, voiceId);
  if (v.to_member === v.me) await db.query('update voices set heard_at = coalesce(heard_at, $2) where id = $1', [v.id, Date.now()]);
  return { ok: true };
}

export async function deleteVoice(db: Db, device: string, voiceId: string) {
  const v = await myVoice(db, device, voiceId);
  await db.query('delete from voices where id = $1', [v.id]);
  return { ok: true };
}

/* ---------- Local time ---------- */

/** Comes from the phone's clock setting when the plant is opened. Others are given the time there, never the place. */
export async function setClock(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  const { me } = await open(db, plantId, device);
  const share = typeof body.share === 'boolean' ? body.share : me.share_time;
  // Not sharing also forgets what was stored.
  await db.query('update members set share_time = $2, time_zone = $3 where id = $1', [me.id, share, share ? realZone(body.timeZone) : null]);
  return { ok: true };
}

/* ---------- Pausing and leaving ---------- */

export async function setPaused(db: Db, device: string, plantId: string, paused: boolean) {
  return db.tx(async (q) => {
    const { me, now } = await open(q, plantId, device, true);
    if (paused) await q.query('insert into pauses values ($1,$2,$3,null) on conflict do nothing', [id(), me.id, now]);
    else await q.query('update pauses set to_at = $2 where member_id = $1 and to_at is null', [me.id, now]);
    return { ok: true };
  });
}

/** How often this plant hopes to hear from its people. It is one plant, so it changes for everyone in it. */
export async function setRhythm(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  const rhythm = oneOf(body.rhythm, RHYTHMS, 'how often you hope to talk');
  return db.tx(async (q) => {
    const { plant, now } = await open(q, plantId, device, true);
    if (rhythm === plant.rhythm) return { ok: true };
    const { state, streak } = await stateOf(q, plant, now);
    // A plant that is awake starts the new rhythm from today, so a quiet week does not turn into sleep.
    const fresh = state.stage === 'fresh' && state.flowersShown;
    await q.query('update plants set rhythm = $2, rhythm_at = $3, earned = $4 where id = $1', [
      plantId, rhythm, fresh ? now : plant.rhythm_at, Math.max(plant.earned, streak.best)]);
    return { ok: true };
  });
}

/** Flowers stay, without a name. The person's notes, voice notes, stories, gifts and answers go with them. */
export async function leave(db: Db, device: string, plantId: string) {
  return db.tx(async (q) => {
    const { me, now } = await open(q, plantId, device, true);
    await q.query('delete from notes where member_id = $1', [me.id]);
    await q.query('delete from voices where from_member = $1 or to_member = $1', [me.id]);
    await q.query('delete from stories where member_id = $1', [me.id]);
    await q.query('delete from story_hearers where member_id = $1', [me.id]);
    await q.query('delete from gestures where from_member = $1 or to_member = $1', [me.id]);
    await q.query('delete from checks where member_id = $1', [me.id]);
    await q.query('delete from dates where member_id = $1', [me.id]);
    await q.query('update invites set revoked = true, voice = null where created_by = $1 and accepted_at is null', [me.id]);
    // Anyone still waiting for this person's approval needs a new link.
    await q.query(
      `update members set pending_device_id = null, pending_name = null where id in
       (select member_id from invites where created_by = $1)`, [me.id]);
    await q.query(`update members set status = 'left', name = null, device_id = null, time_zone = null, left_at = $2 where id = $1`, [me.id, now]);
    const rest = await one(q, `select 1 from members where plant_id = $1 and status = 'active' and device_id is not null`, [plantId]);
    if (!rest) {
      await q.query('delete from events where plant_id = $1', [plantId]);
      await q.query('delete from plants where id = $1', [plantId]);
    }
    return { ok: true };
  });
}

/* ---------- Reading ---------- */

export async function listPlants(db: Queryable, device: string | null) {
  if (!device) return [];
  return db.query<{ id: string; name: string; sample: boolean }>(
    `select p.id, p.name, p.sample from plants p join members m on m.plant_id = p.id
     where m.device_id = $1 and m.status = 'active' order by p.planted_at desc`,
    [device],
  );
}

export async function stateOf(q: Queryable, plant: PlantRow, now: number) {
  const members = await membersOf(q, plant.id);
  const pauses = await q.query<{ member_id: string; from_at: number; to_at: number | null }>(
    'select p.* from pauses p join members m on m.id = p.member_id where m.plant_id = $1 order by from_at', [plant.id]);
  const rows = await q.query<EventRow>('select * from events where plant_id = $1 order by at', [plant.id]);
  const events: PlantEvent[] = rows.map((e) => ({
    id: e.id, kind: e.kind, at: e.at, day: e.day, by: e.by_member, with: e.with_member, confirmedAt: e.confirmed_at, more: e.more,
  }));
  const active: Span[] = members.flatMap((m) => {
    if (m.joined_at === null) return [];
    const spans: Span[] = [];
    let from = m.joined_at;
    for (const p of pauses.filter((x) => x.member_id === m.id)) {
      spans.push({ from, to: p.from_at });
      from = p.to_at ?? Infinity;
    }
    const end = m.left_at ?? Infinity;
    if (from < end) spans.push({ from, to: end });
    return spans.filter((s) => s.to > s.from);
  });
  return {
    members,
    pauses,
    events,
    state: readPlant({ plantedAt: plant.planted_at, rhythm: plant.rhythm, rhythmAt: plant.rhythm_at, events, active, now }),
    streak: readStreak({
      plantedAt: plant.planted_at, rhythm: plant.rhythm, timeZone: plant.time_zone, events, frozen: frozenSpans(active, now), now,
    }),
  };
}

export async function viewPlant(db: Queryable, device: string | null, plantId: string) {
  const { plant, me, now } = await open(db, plantId, device);
  const { members, pauses, events, state, streak } = await stateOf(db, plant, now);
  const paused = pauses.some((p) => p.member_id === me.id && p.to_at === null);
  const today = localDay(now, plant.time_zone);

  const requests = await db.query<{ id: string; pending_name: string; name: string }>(
    `select m.id, m.pending_name, m.name from members m where m.plant_id = $1 and m.pending_device_id is not null and
     (select i.created_by from invites i where i.member_id = m.id and i.accepted_at is not null order by i.accepted_at desc limit 1) = $2`,
    [plantId, me.id]);
  const notes = await db.query<NoteRow>(
    `select * from notes where plant_id = $1 and (device_id = $2 or shared) and status <> 'dismissed' order by created_at desc limit 20`,
    [plantId, device]);
  const voices = await db.query<{ id: string; from_member: string; to_member: string; created_at: number; heard_at: number | null }>(
    `select id, from_member, to_member, created_at, heard_at from voices
     where plant_id = $1 and (from_member = $2 or to_member = $2) and expires_at > $3 order by created_at desc limit 50`,
    [plantId, me.id, Date.now()]);
  // Both halves answered: the live refresh must not take the card away between them.
  const checked = await db.query<{ event_id: string }>('select event_id from checks where member_id = $1 and glad is not null and would_have is not null', [me.id]);

  // Only this member hears about their own branch, and never while paused.
  const lastMine = Math.max(plant.planted_at, me.joined_at ?? 0, ...events.filter((e) => e.by === me.id || e.with === me.id).map((e) => e.at));
  const branchReady =
    plant.circle === 'family' && !paused && state.stage === 'fresh' && now - lastMine >= schedule(plant.rhythm).nudges[0]! * DAY;

  // The plant acts up only for the person looking, and never while they are paused or have just tried.
  const { drama, tongue, names, place } = await prefsOf(db, me.id);
  const step = drama && !paused && !state.held && !state.frozen ? stepFor(plant.rhythm, state.quietDays, true) : null;
  const last = state.flowers.at(-1);

  return {
    id: plant.id,
    name: plant.name,
    circle: plant.circle,
    rhythm: plant.rhythm,
    sample: plant.sample,
    me: { id: me.id, name: me.name!, colour: me.colour, paused, drama, tongue, names, place, shareTime: me.share_time, timeZone: me.time_zone },
    people: members.map((m) => ({
      id: m.id,
      name: m.name,
      colour: m.colour,
      // "Joined" is shown so an unused seed can be sent again. A pause is never shown.
      status: m.status,
      leaves: state.leaves[m.id] ?? 0,
      /** Minutes ahead of UTC, from their own phone's clock. Null when they have not shared it. */
      clock: m.status === 'active' && m.share_time && m.time_zone ? offsetOf(m.time_zone, Date.now()) : null,
    })),
    plant: {
      stage: state.stage,
      mood: step ? faceOf(step) : state.mood,
      step,
      quietDays: step ? state.quietDays : 0,
      since: state.since,
      say: sayNow({
        step, stage: state.stage, nudge: state.nudge && !paused, flowersShown: state.flowersShown,
        flowers: state.flowers.length, budding: !!last && !last.open, seed: `quiet:${plant.id}:${state.since}:`, tongue,
      }),
      nudge: state.nudge && !paused,
      flowersShown: state.flowersShown,
    },
    flowers: state.flowers.map((f) => {
      const e = events.find((x) => x.id === f.eventId)!;
      return { id: f.eventId, by: e.by, with: e.with, colours: f.members, special: f.special, open: f.open, day: f.day, more: f.more };
    }),
    streak: { ...streak, earned: Math.max(streak.best, plant.earned) },
    dates: upcoming(await datesOf(db, plantId), today, me.id),
    // Only the person who can answer sees that a conversation is waiting.
    toConfirm: events
      .filter((e) => isTalk(e.kind) && e.with === me.id && e.confirmedAt === null && now - e.at < 7 * DAY)
      .map((e) => ({ id: e.id, kind: e.kind, by: e.by, today: e.day === today })),
    requests: requests.map((r) => ({ memberId: r.id, invitedAs: r.name, name: r.pending_name })),
    branchReady,
    unchecked: events
      .filter((e) => isTalk(e.kind) && (e.by === me.id || (e.with === me.id && e.confirmedAt !== null)))
      .filter((e) => e.day === today && !checked.some((c) => c.event_id === e.id))
      .map((e) => ({ id: e.id, about: e.by === me.id ? e.with : e.by })),
    notes: notes.map((n) =>
      n.device_id === device
        ? { ...showNote(n), mine: true, by: n.member_id }
        : // Others see what was shared, not how it was made.
          { id: n.id, about: n.about_member, transcript: n.transcript, question: n.status === 'used' ? n.question : null, shared: true, mine: false, by: n.member_id, status: n.status, kind: null, sourceWords: null, followUp: null, sample: n.sample },
    ),
    // Whether it was played is told only to the listener, so nobody is left counting.
    voices: voices.map((x) => ({
      id: x.id, from: x.from_member, to: x.to_member, at: x.created_at, isNew: x.to_member === me.id && x.heard_at === null,
    })),
    stories: await storiesFor(db, plantId, me.id),
    gestures: await gesturesFor(db, me.id),
    demo: plant.demo
      ? { today, quietDays: state.quietDays, held: state.held, frozen: state.frozen, movedDays: Math.round(plant.demo_offset / DAY) }
      : null,
    sarvam: { live: sarvam.sarvamIsLive() },
  };
}
export type PlantView = Awaited<ReturnType<typeof viewPlant>>;
export type NoteView = PlantView['notes'][number];
export type InviteView = Awaited<ReturnType<typeof viewInvite>>;

/* ---------- Demo plants only ---------- */

async function openDemo(q: Queryable, plantId: string, device: string) {
  const got = await open(q, plantId, device, true);
  if (!got.plant.demo) throw new UserError('Time can only be moved on a demo plant.', 403);
  return got;
}

export async function moveTime(db: Db, device: string, plantId: string, body: Record<string, unknown>) {
  return db.tx(async (q) => {
    const { plant, now } = await openDemo(q, plantId, device);
    let add = 0;
    if (body.to !== undefined) {
      const target = oneOf(body.to, ['asleep', 'faded', 'dry'] as const, 'a stage');
      const order: Stage[] = ['fresh', 'asleep', 'faded', 'dry'];
      const stage = async (t: number) => (await stateOf(q, plant, t)).state.stage;
      while (order.indexOf(await stage(now + add)) < order.indexOf(target)) {
        add += DAY;
        if (add > 400 * DAY) throw new UserError('The plant is resting because fewer than two people are active, so it will not fade.', 409);
      }
    } else {
      const days = Number(body.days);
      if (![1, 2, 7].includes(days)) throw new UserError('Choose how far to move.');
      add = days * DAY;
    }
    await q.query('update plants set demo_offset = demo_offset + $2 where id = $1', [plantId, add]);
    return { ok: true };
  });
}

/** A ready-made family, marked as a sample. Only the viewer is a real person. */
export async function createSampleFamily(db: Db, device: string, body: Record<string, unknown>) {
  const existing = await one<{ id: string }>(
    db, `select p.id from plants p join members m on m.plant_id = p.id where p.sample and m.device_id = $1 and m.status = 'active'
         and exists (select 1 from stories s where s.plant_id = p.id)`, [device]);
  if (existing) return existing;
  const plantId = id();
  const now = Date.now();
  const start = now - 31 * DAY;
  return db.tx(async (q) => {
    await q.query('insert into plants values ($1,$2,$3,$4,$5,$6,true,true,0)', [
      plantId, 'Sample family', 'family', 'weekly', zone(body.timeZone), start]);
    const who: Record<string, string> = {};
    for (const [name, colour] of [['You', 'hibiscus'], ['Paatti', 'marigold'], ['Appa', 'sangu'], ['Meena', 'jasmine']] as const) {
      who[name] = id();
      // Appa works in Singapore and Meena studies in London, so their evenings differ.
      const place = { You: null, Paatti: 'Asia/Kolkata', Appa: 'Asia/Singapore', Meena: 'Europe/London' }[name];
      await q.query(
        `insert into members (id, plant_id, device_id, name, colour, status, joined_at, time_zone) values ($1,$2,$3,$4,$5,'active',$6,$7)`,
        [who[name], plantId, name === 'You' ? device : null, name, colour, start, place]);
    }
    const plant = (await one<PlantRow>(q, 'select * from plants where id = $1', [plantId]))!;
    const talk = async (a: string, b: string, kind: Kind, daysAgo: number) => {
      const at = now - daysAgo * DAY;
      const e = await record(q, plant, who[a]!, who[b]!, kind, at);
      if (isTalk(kind)) await q.query('update events set confirmed_at = $2 where id = $1', [e.eventId, at + DAY / 24]);
    };
    await talk('Paatti', 'You', 'conversation', 29);
    await talk('Meena', 'You', 'conversation', 21);
    await talk('Appa', 'Meena', 'conversation', 14);
    await talk('Paatti', 'Meena', 'conversation', 8);
    await talk('Appa', 'You', 'conversation', 6);
    await talk('Meena', 'Appa', 'voice', 4);
    await talk('Paatti', 'You', 'meeting', 3);
    const soon = localDay(now + 5 * DAY, plant.time_zone).split('-').map(Number);
    await q.query(`insert into dates values ($1,$2,'birthday','Paatti',$3,$4,$5,null,$6,$7)`, [id(), plantId, who.Paatti, soon[1], soon[2], who.You, now]);
    const story = id();
    const s = SAMPLE_STORY;
    await q.query(
      `insert into stories (id, plant_id, member_id, title, words, language, url, seconds, created_at) values ($1,$2,$3,$4,$5,'ta-IN',$6,$7,$8)`,
      [story, plantId, who.Paatti, s.title, s.words, s.url, s.seconds, now - 3 * 3_600_000]);
    for (const name of ['You', 'Appa', 'Meena']) await q.query('insert into story_hearers values ($1,$2,null)', [story, who[name]]);
    await q.query(
      `insert into story_versions (story_id, language, words, question, source_words, url) values ($1,'en-IN',$2,$3,$4,$5)`,
      [story, s.english.words, s.english.question, s.english.sourceWords, s.english.url]);
    const letter = id();
    const l = SAMPLE_LETTER;
    await q.query(
      `insert into stories (id, plant_id, member_id, kind, writer, title, words, language, url, created_at) values ($1,$2,$3,'letter',$4,$5,$6,'ta-IN',$7,$8)`,
      [letter, plantId, who.Appa, l.writer, l.title, l.words, l.url, now - 26 * 3_600_000]);
    for (const name of ['You', 'Paatti', 'Meena']) await q.query('insert into story_hearers values ($1,$2,null)', [letter, who[name]]);
    await q.query(
      `insert into story_versions (story_id, language, words, question, source_words) values ($1,'en-IN',$2,$3,$4)`,
      [letter, l.english.words, l.english.question, l.english.sourceWords]);
    await q.query(`insert into gestures values ($1,$2,$3,$4,'coffee',$5,$6,null)`, [id(), plantId, who.Appa, who.You, 'One tumbler, extra strong, for your exam week.', now]);
    return { id: plantId };
  });
}

export async function sampleTalk(db: Db, device: string, plantId: string) {
  return db.tx(async (q) => {
    const { plant, now } = await openDemo(q, plantId, device);
    if (!plant.sample) throw new UserError('Only the sample family can do this.', 403);
    const others = (await membersOf(q, plantId)).filter((m) => m.device_id === null && m.status === 'active');
    for (let i = 0; i < others.length; i++)
      for (let j = i + 1; j < others.length; j++) {
        const [a, b] = [others[i]!, others[j]!];
        const r = await record(q, plant, a.id, b.id, 'conversation', now);
        if (r.result === 'grew') {
          await q.query('update events set confirmed_at = $2 where id = $1', [r.eventId, now]);
          return { message: `${a.name} and ${b.name} talked. Their flower has both colours.` };
        }
      }
    throw new UserError('Everyone in the sample has talked today. Move time on by a day first.', 409);
  });
}
