import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { openEmbedded, type Db } from '@/lib/db';
import { DAY } from '@/lib/plant';
import { runReminders } from '@/lib/reminders';
import * as s from '@/lib/service';
import * as t from '@/lib/stories';

let db: Db;
beforeAll(async () => { db = await openEmbedded(); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const voice = { bytes: new Uint8Array(1000), type: 'audio/webm' };
async function planted() {
  vi.stubEnv('SARVAM_API_KEY', '');
  const device = (await s.newDevice(db)).id;
  const { id } = await s.createPlant(db, device, { name: 'Home', myName: 'Kavi', theirName: 'Appa', circle: 'pair', rhythm: 'weekly' });
  const appa = (await s.viewPlant(db, device, id)).people.find((p) => p.name === 'Appa')!.id;
  return { device, id, appa };
}
const kept = async (plant: string) =>
  (await db.query<{ n: number }>('select count(*)::int as n from invites where plant_id = $1 and voice is not null', [plant]))[0]!.n;

it('counts making a story ready against the daily limit, so editing cannot spend without end', async () => {
  const p = await planted();
  const { id: story } = await t.addStory(db, p.device, p.id, { words: 'We ate mangoes by the river.', hearers: JSON.stringify([p.appa]) }, voice);
  vi.stubEnv('SARVAM_API_KEY', 'test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const sarvam = vi.fn(async (url: string) => Response.json(url.endsWith('text-to-speech')
    ? { audios: ['AAAA'] } : { choices: [{ message: { content: 'ஆத்தங்கரையில மாம்பழம் சாப்பிட்டோம்.' }, finish_reason: 'stop' }] }));
  vi.stubGlobal('fetch', sarvam);
  const edit = async (n: number) => {
    await t.editWords(db, p.device, p.id, story, { words: `We ate ${n} mangoes by the river.` });
    await t.prepareStory(db, p.device, story);
  };
  for (let n = 0; n < 60; n++) await edit(n);
  const spent = sarvam.mock.calls.length;
  expect(spent).toBeGreaterThan(0);
  for (let n = 60; n < 80; n++) await edit(n);
  expect(sarvam.mock.calls.length).toBe(spent);
  // The person's own words are saved all the same.
  expect((await t.openStory(db, p.device, p.id, story)).words).toBe('We ate 79 mangoes by the river.');
});

it('keeps only the newest invitation’s voice, and limits how many are made in a day', async () => {
  const p = await planted();
  const make = (v: typeof voice | null) => s.createInvite(db, p.device, p.id, p.appa, v);
  for (let n = 0; n < 20; n++) await make(voice);
  expect(await kept(p.id)).toBe(1);
  await expect(make(voice)).rejects.toThrow(/enough voice notes/);
  // A link without a recording can still be made.
  const { path } = await make(null);
  expect((await s.viewInvite(db, null, path.slice(3))).state).toBe('open');
  expect(await kept(p.id)).toBe(0);
});

it('refuses a recording when invitations have used their space', async () => {
  const p = await planted();
  await s.createInvite(db, p.device, p.id, p.appa, voice);
  await db.query(`update invites set voice = decode(repeat('00', 50000000), 'hex') where plant_id = $1`, [p.id]);
  const q = await planted();
  await expect(s.createInvite(db, q.device, q.id, q.appa, voice)).rejects.toThrow(/no room/);
  await db.query('update invites set voice = null');
});

it('clears the voice of invitations that have expired', async () => {
  const p = await planted();
  await s.createInvite(db, p.device, p.id, p.appa, voice);
  await runReminders(db);
  expect(await kept(p.id)).toBe(1);
  await runReminders(db, Date.now() + 8 * DAY);
  expect(await kept(p.id)).toBe(0);
});
