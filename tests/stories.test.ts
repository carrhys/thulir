import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { offsetOf, timeThere } from '@/lib/clock';
import { openEmbedded, type Db } from '@/lib/db';
import * as g from '@/lib/gestures';
import { SCRIPTS } from '@/lib/moods';
import { DAY } from '@/lib/plant';
import { quoteIsReal } from '@/lib/sarvam';
import { SAMPLE_STORY } from '@/lib/samples';
import { setPrefs } from '@/lib/reminders';
import * as s from '@/lib/service';
import * as t from '@/lib/stories';
import { existsSync } from 'node:fs';

let db: Db;
beforeAll(async () => {
  db = await openEmbedded();
});
beforeEach(() => vi.stubEnv('SARVAM_API_KEY', ''));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const voice = { bytes: new Uint8Array([1, 2, 3]), type: 'audio/webm;codecs=opus' };
const TAMIL = 'வாசல்ல மல்லிகை பூத்திருக்கு. தாத்தா தினமும் தண்ணி ஊத்துவார்.';
const ENGLISH = 'The jasmine at the gate has flowered. Thatha would water it every day.';

/** Paatti's plant, with Kavi and Meena joined. */
async function family() {
  const device = async () => (await s.newDevice(db)).id;
  const [paatti, kavi, meena] = [await device(), await device(), await device()];
  const { id } = await s.createPlant(db, paatti, { name: 'Home', myName: 'Paatti', theirName: 'Kavi', circle: 'family', rhythm: 'weekly' });
  await s.addPerson(db, paatti, id, { name: 'Meena' });
  const who = Object.fromEntries((await s.viewPlant(db, paatti, id)).people.map((p) => [p.name!, p.id]));
  for (const [name, d] of [['Kavi', kavi], ['Meena', meena]] as const) {
    const { path } = await s.createInvite(db, paatti, id, who[name]!, null);
    await s.acceptInvite(db, d, path.slice(3), { name });
    await s.answerRequest(db, paatti, id, who[name]!, true);
  }
  return { id, paatti, kavi, meena, who };
}
/** Sarvam's answers, in the order they are asked for. */
function sarvamSays(...replies: string[]) {
  vi.stubEnv('SARVAM_API_KEY', 'test');
  const asked: { url: string; body: any }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => {
    asked.push({ url, body: JSON.parse(init.body) });
    return Response.json(url.endsWith('text-to-speech')
      ? { audios: [Buffer.from('mp3').toString('base64')] }
      : { choices: [{ message: { content: replies.shift() ?? '' }, finish_reason: 'stop' }] });
  }));
  return asked;
}

describe('story fruit', () => {
  it('is known only to its teller and the people they chose', async () => {
    const f = await family();
    const { id } = await t.addStory(db, f.paatti, f.id, { words: TAMIL, language: 'ta-IN', hearers: JSON.stringify([f.who.Kavi]) }, voice);
    expect((await s.viewPlant(db, f.kavi, f.id)).stories).toMatchObject([{ id, isNew: true, mine: false, language: 'Tamil', hearers: [] }]);
    expect((await s.viewPlant(db, f.paatti, f.id)).stories).toMatchObject([{ id, isNew: false, mine: true, hearers: [f.who.Kavi] }]);
    expect((await s.viewPlant(db, f.meena, f.id)).stories).toEqual([]);
    const stranger = (await s.newDevice(db)).id;
    for (const d of [f.meena, stranger]) {
      await expect(t.openStory(db, d, f.id, id)).rejects.toThrow();
      await expect(t.storyAudio(db, d, f.id, id, 'audio')).rejects.toThrow();
      await expect(t.translate(db, d, f.id, id)).rejects.toThrow();
      await expect(t.correct(db, d, f.id, id, { words: 'x' })).rejects.toThrow();
    }
    expect((await t.storyAudio(db, f.kavi, f.id, id, 'audio')).type).toBe('audio/webm');
    await t.heardStory(db, f.kavi, f.id, id);
    expect((await s.viewPlant(db, f.kavi, f.id)).stories[0]!.isNew).toBe(false);
    await expect(t.removeStory(db, f.kavi, f.id, id)).rejects.toThrow(/Only the person/);
    await expect(t.editWords(db, f.kavi, f.id, id, { words: 'x' })).rejects.toThrow(/Only the person/);
    await t.removeStory(db, f.paatti, f.id, id);
    await expect(t.openStory(db, f.kavi, f.id, id)).rejects.toThrow(/not here/);
  });
  it('must be for someone real, and earns no leaves', async () => {
    const f = await family();
    for (const hearers of [undefined, '[]', '["nobody"]', JSON.stringify([f.who.Paatti])])
      await expect(t.addStory(db, f.paatti, f.id, { words: TAMIL, hearers }, voice)).rejects.toThrow(/who can hear/);
    await t.addStory(db, f.paatti, f.id, { hearers: JSON.stringify([f.who.Kavi]) }, voice);
    const v = await s.viewPlant(db, f.paatti, f.id);
    expect(v.people.reduce((n, p) => n + p.leaves, 0)).toBe(0);
    expect(v.stories[0]!.title).toBe('A story');
  });
  it('is translated once, asks about real words, and can be corrected', async () => {
    const f = await family();
    const { id } = await t.addStory(db, f.paatti, f.id, { words: TAMIL, language: 'ta-IN', hearers: JSON.stringify([f.who.Kavi]) }, voice);
    const asked = sarvamSays('Jasmine at the gate', ENGLISH, 'WORDS: water it every day\nASK: Did Thatha sing to it too?');
    await t.prepareStory(db, f.paatti, id);
    expect(asked).toHaveLength(4);
    expect(await t.translate(db, f.kavi, f.id, id)).toMatchObject({ language: 'English', words: ENGLISH, question: 'Did Thatha sing to it too?', byHand: false });
    expect((await t.read(db, f.kavi, f.id, id)).audio).toMatch(/reading$/);
    expect(asked).toHaveLength(4); // nothing was asked for twice
    expect((await t.storyAudio(db, f.kavi, f.id, id, 'reading')).type).toBe('audio/mpeg');
    const fixed = await t.correct(db, f.kavi, f.id, id, { words: 'The jasmine has flowered. Thatha loved it.' });
    expect(fixed).toMatchObject({ byHand: true, audio: null, question: null });
    await t.editWords(db, f.paatti, f.id, id, { words: `${TAMIL} அவ்வளவுதான்.` });
    expect((await t.openStory(db, f.kavi, f.id, id)).other).toBeNull();
  });
  it('never shows an invented translation', async () => {
    const f = await family();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { id } = await t.addStory(db, f.paatti, f.id, { words: TAMIL, language: 'ta-IN', hearers: JSON.stringify([f.who.Kavi]) }, voice);
    sarvamSays('', TAMIL); // blank, then not English
    await expect(t.translate(db, f.kavi, f.id, id)).rejects.toThrow(/did not come out right/);
    expect(await t.openStory(db, f.kavi, f.id, id)).toMatchObject({ words: TAMIL, other: null });
  });
  it('leaves with its teller', async () => {
    const f = await family();
    const { id } = await t.addStory(db, f.kavi, f.id, { words: TAMIL, hearers: JSON.stringify([f.who.Paatti]) }, voice);
    await s.leave(db, f.kavi, f.id);
    await expect(t.openStory(db, f.paatti, f.id, id)).rejects.toThrow();
  });
  it('is ready to hear in the sample family without a key', async () => {
    const d = (await s.newDevice(db)).id;
    const { id } = await s.createSampleFamily(db, d, {});
    const v = await s.viewPlant(db, d, id);
    expect(v.stories.map((x) => x.kind)).toEqual(['voice', 'letter']);
    const story = await t.openStory(db, d, id, v.stories[0]!.id);
    expect(story).toMatchObject({ audio: SAMPLE_STORY.url, other: { audio: SAMPLE_STORY.english.url } });
    expect((await t.read(db, d, id, v.stories[0]!.id)).audio).toBe(SAMPLE_STORY.english.url);
    expect(quoteIsReal(SAMPLE_STORY.english.sourceWords, SAMPLE_STORY.english.words)).toBe(true);
    expect(v.gestures).toMatchObject([{ kind: 'coffee', seen: false }]);
    expect(await s.createSampleFamily(db, d, {})).toEqual({ id });
  });
});

describe('thank you, sorry and gifts', () => {
  it('reach one person only, earn nothing, and fade after they are seen', async () => {
    const f = await family();
    await g.sendGesture(db, f.kavi, f.id, { kind: 'sorry', toId: f.who.Paatti, words: 'I forgot to call.' });
    await g.sendGesture(db, f.kavi, f.id, { kind: 'coffee', toId: f.who.Paatti });
    const mine = async (d: string) => (await s.viewPlant(db, d, f.id)).gestures;
    expect((await mine(f.paatti)).map((x) => x.kind).sort()).toEqual(['coffee', 'sorry']);
    expect(await mine(f.meena)).toEqual([]);
    expect(await mine(f.kavi)).toEqual([]);
    expect((await s.viewPlant(db, f.kavi, f.id)).people.every((p) => p.leaves === 0)).toBe(true);
    for (const x of await mine(f.paatti)) {
      await g.seeGesture(db, f.meena, f.id, x.id); // someone else's look changes nothing
      expect((await mine(f.paatti)).find((y) => y.id === x.id)!.seen).toBe(false);
      await g.putAway(db, f.meena, f.id, x.id);
      await g.seeGesture(db, f.paatti, f.id, x.id);
    }
    vi.useFakeTimers({ now: Date.now() + 2 * DAY, toFake: ['Date'] });
    expect((await mine(f.paatti)).map((x) => x.kind)).toEqual(['sorry']);
    await expect(g.sendGesture(db, f.kavi, f.id, { kind: 'gold', toId: f.who.Paatti })).rejects.toThrow(/Choose what/);
    await expect(g.sendGesture(db, f.kavi, f.id, { kind: 'mango', toId: f.who.Kavi })).rejects.toThrow(/who it is for/);
  });
});

describe('good time to call', () => {
  it('tells the time there, not the place, and only when shared', async () => {
    const f = await family();
    await s.setClock(db, f.kavi, f.id, { timeZone: 'Europe/London' });
    await s.setClock(db, f.meena, f.id, { timeZone: 'Mars/Base' });
    const v = await s.viewPlant(db, f.paatti, f.id);
    const clock = (name: string) => v.people.find((p) => p.name === name)!.clock;
    expect(clock('Kavi')).toBe(offsetOf('Europe/London', Date.now()));
    expect(clock('Meena')).toBeNull();
    expect(JSON.stringify(v)).not.toContain('London');
    await s.setClock(db, f.kavi, f.id, { share: false, timeZone: 'Europe/London' });
    expect((await s.viewPlant(db, f.paatti, f.id)).people.find((p) => p.name === 'Kavi')!.clock).toBeNull();
    expect((await s.viewPlant(db, f.kavi, f.id)).me).toMatchObject({ shareTime: false, timeZone: null });
  });
  it('reads the clock', () => {
    const at = Date.UTC(2026, 11, 27, 13, 40);
    expect(offsetOf('Asia/Kolkata', at)).toBe(330);
    expect(offsetOf('Europe/London', Date.UTC(2026, 6, 1))).toBe(60);
    expect(timeThere(330, at)).toEqual({ light: 'night', time: '7:10 in the evening', good: true });
    expect(timeThere(0, Date.UTC(2026, 0, 1, 0, 5))).toEqual({ light: 'night', time: '12:05 at night', good: false });
    expect(timeThere(-300, Date.UTC(2026, 0, 1, 17, 0))).toMatchObject({ light: 'day', time: '12:00 in the afternoon' });
  });
});

it('has a recording of everything the plant can say', () => {
  for (const l of ['ta', 'hi', 'en']) expect(existsSync(`public/voice/welcome.${l}.mp3`), l).toBe(true);
  for (const x of SCRIPTS) for (const l of ['ta', 'en']) expect(existsSync(`public/voice/${x.id}.${l}.mp3`), x.id).toBe(true);
});

it('moves the plant for one person only, and ignores places that do not exist', async () => {
  const f = await family();
  const at = async (d: string) => (await s.viewPlant(db, d, f.id)).me.place;
  expect(await at(f.kavi)).toBe('home');
  await setPrefs(db, f.kavi, f.id, { place: 'desk' });
  await setPrefs(db, f.kavi, f.id, { drama: true });
  await setPrefs(db, f.kavi, f.id, { place: 'moon' });
  await setPrefs(db, f.kavi, f.id, { place: 'toString' });
  expect(await at(f.kavi)).toBe('desk');
  expect(await at(f.paatti)).toBe('home');
});
