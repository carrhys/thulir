import { cookies } from 'next/headers';
import { after } from 'next/server';
import { getDb } from '@/lib/db';
import { UserError } from '@/lib/errors';
import * as g from '@/lib/gestures';
import * as l from '@/lib/link';
import * as push from '@/lib/push';
import * as r from '@/lib/reminders';
import * as s from '@/lib/service';
import { spokenPage } from '@/lib/spoken';
import * as t from '@/lib/stories';

export const dynamic = 'force-dynamic';

const COOKIE = 'thulir_device';
type Ctx = { params: Promise<{ path: string[] }> };

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

/** iPhones ask for audio in pieces, and will not play a reply that ignores that. */
function sound(req: Request, v: { bytes: Uint8Array; type: string }): Response {
  const bytes = new Uint8Array(v.bytes);
  const headers = { 'content-type': v.type, 'cache-control': 'private, no-store', 'accept-ranges': 'bytes' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (!m || (!m[1] && !m[2])) return new Response(bytes, { headers });
  const size = bytes.length;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${size}` } });
  return new Response(bytes.slice(from, to + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${from}-${to}/${size}` } });
}

/** Postgres cannot store this character, and no keyboard types it. */
const NUL = /\0/g;
/** What was sent, as named values. Anything else counts as nothing sent. */
const fields = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'string' ? v.replace(NUL, '') : v]))
    : {};
async function pathOf(ctx: Ctx): Promise<string[]> {
  const { path } = await ctx.params;
  if (path.some((p) => p.includes('\0'))) throw new UserError('Not found.', 404);
  return path;
}
const hostOf = (origin: string) => (URL.canParse(origin) ? new URL(origin).host : null);

async function guarded(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong here. Try again in a moment.' }, 500);
  }
}

export const GET = (req: Request, ctx: Ctx) =>
  guarded(async () => {
    const [a, b, c, d, e] = await pathOf(ctx);
    const db = await getDb();
    if (a === 'spoken' && b && c && !d) return sound(req, await spokenPage(db, b, c));
    const device = await s.deviceFor(db, (await cookies()).get(COOKIE)?.value);
    if (a === 'plants' && !b) return json(await s.listPlants(db, device));
    if (a === 'plants' && b && !c) return json(await s.viewPlant(db, device, b));
    if (a === 'plants' && b && c === 'stories' && d) {
      if (!e) return json(await t.openStory(db, device, b, d));
      if (e === 'audio' || e === 'reading' || e === 'own') return sound(req, await t.storyAudio(db, device, b, d, e));
      if (e === 'photo') {
        const page = await t.storyAudio(db, device, b, d, e);
        return new Response(new Uint8Array(page.bytes), { headers: { 'content-type': page.type, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
      }
    }
    if (a === 'invites' && b && !c) return json(await s.viewInvite(db, device, b));
    if (a === 'invites' && b && c === 'voice') return sound(req, await s.inviteVoice(db, b));
    if (a === 'voices' && b && !c) return sound(req, await s.playVoice(db, device, b));
    if (a === 'link' && !b) return json(await l.linkState(db, device));
    if (a === 'push' && !b) return json(await push.pushKey(db));
    throw new UserError('Not found.', 404);
  });

export const POST = (req: Request, ctx: Ctx) =>
  guarded(async () => {
    // The cookie is SameSite=Lax; this also refuses cross-site posts outright.
    const origin = req.headers.get('origin');
    if (origin && hostOf(origin) !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host')))
      throw new UserError('This request came from another site.', 403);
    if (Number(req.headers.get('content-length') ?? 0) > 2_000_000) throw new UserError('That is too large to send.', 413);

    const [a, b, c, d, e] = await pathOf(ctx);
    const db = await getDb();
    const jar = await cookies();
    let token = jar.get(COOKIE)?.value ?? '';
    let device = await s.deviceFor(db, token);
    if (!device) {
      const made = await s.newDevice(db);
      device = made.id;
      token = made.token;
      jar.set(COOKIE, made.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production' && !isLocal(req),
        path: '/',
        maxAge: 60 * 60 * 24 * 400,
      });
    }

    const isForm = (req.headers.get('content-type') ?? '').startsWith('multipart/form-data');
    const form = isForm ? await req.formData().catch(() => { throw new UserError('That did not arrive in one piece. Try again.'); }) : null;
    const audio = form?.get('audio');
    const voice = audio instanceof Blob ? { bytes: new Uint8Array(await audio.arrayBuffer()), type: audio.type } : null;
    const picture = form?.get('photo');
    const photo = picture instanceof Blob ? new Uint8Array(await picture.arrayBuffer()) : null;
    const body = fields(form ? Object.fromEntries([...form].filter(([, x]) => typeof x === 'string')) : await req.json().catch(() => null));

    if (a === 'plants' && !b) return json(await s.createPlant(db, device, body), 201);
    if (a === 'sample-family') return json(await s.createSampleFamily(db, device, body), 201);
    if (a === 'plants' && b) {
      if (c === 'people' && !d) return json(await s.addPerson(db, device, b, body), 201);
      if (c === 'people' && d && e === 'invite') return json(await s.createInvite(db, device, b, d, voice), 201);
      if (c === 'people' && d && e === 'voice' && voice) return json(await s.sendVoice(db, device, b, d, voice), 201);
      if (c === 'people' && d && e === 'answer') return json(await s.answerRequest(db, device, b, d, body.yes === true));
      if (c === 'contact') return json(await s.logContact(db, device, b, body), 201);
      if (c === 'events' && d && e === 'confirm') return json(await s.confirmEvent(db, device, b, d));
      if (c === 'events' && d && e === 'check') return json(await s.answerCheck(db, device, b, d, body));
      if (c === 'transcribe' && audio instanceof Blob) return json(await s.transcribeNote(db, device, b, audio));
      if (c === 'notes') return json(await s.createNote(db, device, b, body), 201);
      if (c === 'pause') return json(await s.setPaused(db, device, b, body.paused === true));
      if (c === 'rhythm') return json(await s.setRhythm(db, device, b, body));
      if (c === 'leave') return json(await s.leave(db, device, b));
      if (c === 'demo' && d === 'time') {
        const moved = await s.moveTime(db, device, b, body);
        await r.remindDemo(db, b);
        return json(moved);
      }
      if (c === 'dates' && d && e === 'delete') return json(await r.removeDate(db, device, b, d));
      if (c === 'dates' && !d) return json(await r.addDate(db, device, b, body), 201);
      if (c === 'prefs') return json(await r.setPrefs(db, device, b, body));
      if (c === 'clock') return json(await s.setClock(db, device, b, body));
      if (c === 'gestures' && !d) return json(await g.sendGesture(db, device, b, body), 201);
      if (c === 'gestures' && d && e === 'seen') return json(await g.seeGesture(db, device, b, d));
      if (c === 'gestures' && d && e === 'away') return json(await g.putAway(db, device, b, d));
      if (c === 'page' && !d) return json(await t.readPage(db, device, b, body, photo));
      if (c === 'letters' && !d) {
        const made = await t.addLetter(db, device, b, body, photo);
        after(() => t.prepareStory(db, device, made.id));
        return json(made, 201);
      }
      if (c === 'stories' && !d) {
        const made = await t.addStory(db, device, b, body, voice);
        // The English is made ready while the storyteller puts the phone down.
        after(() => t.prepareStory(db, device, made.id));
        return json(made, 201);
      }
      if (c === 'stories' && d) {
        if (e === 'heard') return json(await t.heardStory(db, device, b, d));
        if (e === 'write') return json(await t.writeOut(db, device, b, d));
        if (e === 'words') {
          const done = await t.editWords(db, device, b, d, body);
          after(() => t.prepareStory(db, device, d));
          return json(done);
        }
        if (e === 'translate') return json(await t.translate(db, device, b, d));
        if (e === 'correct') return json(await t.correct(db, device, b, d, body));
        if (e === 'read') return json(await t.read(db, device, b, d, body.own === true));
        if (e === 'delete') return json(await t.removeStory(db, device, b, d));
      }
      if (c === 'mood') return json(await r.tryMood(db, device, b, body));
      if (c === 'demo' && d === 'talk') return json(await s.sampleTalk(db, device, b));
    }
    if (a === 'link') {
      if (!b) return json(await l.makeCode(db, device), 201);
      if (b === 'check') return json(await l.checkCode(db, device, body));
      if (b === 'use') return json(await l.useCode(db, device, body));
      if (b === 'close') return json(await l.closeOthers(db, device, token));
    }
    if (a === 'push' && b === 'on') return json(await push.subscribe(db, device, body));
    if (a === 'push' && b === 'off') return json(await push.unsubscribe(db, device, body));
    if (a === 'invites' && b && c === 'accept') return json(await s.acceptInvite(db, device, b, body));
    if (a === 'notes' && b) {
      if (c === 'answer') return json(await s.answerFollowUp(db, device, b, body));
      if (c === 'speak') return json(await s.speakNote(db, device, b, body));
      if (c === 'delete') return json(await s.deleteNote(db, device, b));
      if (!c) return json(await s.updateNote(db, device, b, body));
    }
    if (a === 'voices' && b) {
      if (c === 'heard') return json(await s.heardVoice(db, device, b));
      if (c === 'delete') return json(await s.deleteVoice(db, device, b));
    }
    throw new UserError('Not found.', 404);
  });

const isLocal = (req: Request) => /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.get('host') ?? '');
