import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';
import { UserError } from '@/lib/errors';
import * as s from '@/lib/service';

export const dynamic = 'force-dynamic';

const COOKIE = 'thulir_device';
type Ctx = { params: Promise<{ path: string[] }> };

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

async function guarded(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong here. Try again in a moment.' }, 500);
  }
}

export const GET = (_req: Request, ctx: Ctx) =>
  guarded(async () => {
    const [a, b, c] = (await ctx.params).path;
    const db = await getDb();
    const device = await s.deviceFor(db, (await cookies()).get(COOKIE)?.value);
    if (a === 'plants' && !b) return json(await s.listPlants(db, device));
    if (a === 'plants' && b && !c) return json(await s.viewPlant(db, device, b));
    if (a === 'invites' && b && !c) return json(await s.viewInvite(db, device, b));
    if (a === 'invites' && b && c === 'voice') {
      const v = await s.inviteVoice(db, b);
      return new Response(new Uint8Array(v.bytes), { headers: { 'content-type': v.type, 'cache-control': 'private, no-store' } });
    }
    throw new UserError('Not found.', 404);
  });

export const POST = (req: Request, ctx: Ctx) =>
  guarded(async () => {
    // The cookie is SameSite=Lax; this also refuses cross-site posts outright.
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host')))
      throw new UserError('This request came from another site.', 403);
    if (Number(req.headers.get('content-length') ?? 0) > 2_000_000) throw new UserError('That is too large to send.', 413);

    const path = (await ctx.params).path;
    const [a, b, c, d, e] = path;
    const db = await getDb();
    const jar = await cookies();
    let device = await s.deviceFor(db, jar.get(COOKIE)?.value);
    if (!device) {
      const made = await s.newDevice(db);
      device = made.id;
      jar.set(COOKIE, made.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production' && !isLocal(req),
        path: '/',
        maxAge: 60 * 60 * 24 * 400,
      });
    }

    const isForm = (req.headers.get('content-type') ?? '').startsWith('multipart/form-data');
    const form = isForm ? await req.formData() : null;
    const audio = form?.get('audio');
    const body = isForm ? {} : ((await req.json().catch(() => ({}))) as Record<string, unknown>);

    if (a === 'plants' && !b) return json(await s.createPlant(db, device, body), 201);
    if (a === 'sample-family') return json(await s.createSampleFamily(db, device, body), 201);
    if (a === 'plants' && b) {
      if (c === 'people' && !d) return json(await s.addPerson(db, device, b, body), 201);
      if (c === 'people' && d && e === 'invite') {
        const voice = audio instanceof Blob ? { bytes: new Uint8Array(await audio.arrayBuffer()), type: audio.type } : null;
        return json(await s.createInvite(db, device, b, d, voice), 201);
      }
      if (c === 'people' && d && e === 'answer') return json(await s.answerRequest(db, device, b, d, body.yes === true));
      if (c === 'contact') return json(await s.logContact(db, device, b, body), 201);
      if (c === 'events' && d && e === 'confirm') return json(await s.confirmEvent(db, device, b, d));
      if (c === 'events' && d && e === 'check') return json(await s.answerCheck(db, device, b, d, body));
      if (c === 'transcribe' && audio instanceof Blob) return json(await s.transcribeNote(db, device, b, audio));
      if (c === 'notes') return json(await s.createNote(db, device, b, body), 201);
      if (c === 'pause') return json(await s.setPaused(db, device, b, body.paused === true));
      if (c === 'leave') return json(await s.leave(db, device, b));
      if (c === 'demo' && d === 'time') return json(await s.moveTime(db, device, b, body));
      if (c === 'demo' && d === 'talk') return json(await s.sampleTalk(db, device, b));
    }
    if (a === 'invites' && b && c === 'accept') return json(await s.acceptInvite(db, device, b, body));
    if (a === 'notes' && b) {
      if (c === 'answer') return json(await s.answerFollowUp(db, device, b, body));
      if (c === 'speak') return json(await s.speakNote(db, device, b));
      if (c === 'delete') return json(await s.deleteNote(db, device, b));
      if (!c) return json(await s.updateNote(db, device, b, body));
    }
    throw new UserError('Not found.', 404);
  });

const isLocal = (req: Request) => /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.get('host') ?? '');
