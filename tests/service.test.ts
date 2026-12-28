import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { openEmbedded, type Db } from '@/lib/db';
import * as s from '@/lib/service';
import { quoteIsReal, suggest } from '@/lib/sarvam';

let db: Db;
beforeAll(async () => {
  db = await openEmbedded();
});
beforeEach(() => vi.stubEnv('SARVAM_API_KEY', ''));
afterEach(() => vi.unstubAllGlobals());

const device = async () => (await s.newDevice(db)).id;
async function pair(demo = true) {
  const [mine, theirs] = [await device(), await device()];
  const { id } = await s.createPlant(db, mine, {
    name: 'Appa and me', myName: 'Kavi', theirName: 'Appa', circle: 'pair', rhythm: 'weekly', timeZone: 'Asia/Kolkata', demo,
  });
  const appa = (await s.viewPlant(db, mine, id)).people.find((p) => p.name === 'Appa')!.id;
  const link = async () => (await s.createInvite(db, mine, id, appa, null)).path.slice(3);
  const join = async () => {
    await s.acceptInvite(db, theirs, await link(), { name: 'Appa' });
    await s.answerRequest(db, mine, id, appa, true);
  };
  const me = (await s.viewPlant(db, mine, id)).me.id;
  return { id, mine, theirs, appa, me, link, join };
}

describe('invitations', () => {
  it('survives previews, and is used up by one acceptance', async () => {
    const p = await pair();
    const token = await p.link();
    for (let i = 0; i < 3; i++) expect((await s.viewInvite(db, null, token)).state).toBe('open');
    await s.acceptInvite(db, p.theirs, token, { name: 'Appa' });
    await expect(s.acceptInvite(db, await device(), token, { name: 'Other' })).rejects.toThrow(/already been used/);
    expect(await s.viewInvite(db, await device(), token)).toEqual({ state: 'used' });
  });
  it('lets only one of two simultaneous acceptances through', async () => {
    const p = await pair();
    const token = await p.link();
    const tries = await Promise.allSettled([s.acceptInvite(db, await device(), token, { name: 'A' }), s.acceptInvite(db, await device(), token, { name: 'B' })]);
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
  });
  it('gives one phone one place, however many links it opens', async () => {
    const [mine, theirs] = [await device(), await device()];
    const { id } = await s.createPlant(db, mine, { name: 'Home', myName: 'Kavi', theirName: 'Appa', circle: 'family', rhythm: 'weekly' });
    const appa = (await s.viewPlant(db, mine, id)).people.find((p) => p.name === 'Appa')!.id;
    const { memberId: amma } = await s.addPerson(db, mine, id, { name: 'Amma' });
    const link = async (who: string) => (await s.createInvite(db, mine, id, who, null)).path.slice(3);
    const [one, two] = [await link(appa), await link(amma)];
    const tries = await Promise.allSettled([s.acceptInvite(db, theirs, one, { name: 'Appa' }), s.acceptInvite(db, theirs, two, { name: 'Amma' })]);
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
    // The link that was refused still works for the person it was meant for.
    const [left, name] = tries[0]!.status === 'fulfilled' ? [two, 'Amma'] : [one, 'Appa'];
    await s.acceptInvite(db, await device(), left, { name });
    // A request left over from before this rule cannot be let in twice.
    await s.answerRequest(db, mine, id, appa, true);
    const { device_id } = (await db.query<{ device_id: string }>('select device_id from members where id = $1', [appa]))[0]!;
    await db.query('update members set pending_device_id = $2 where id = $1', [amma, device_id]);
    await expect(s.answerRequest(db, mine, id, amma, true)).rejects.toThrow(/already in the plant/);
  });
  it('shows nothing until the inviter approves', async () => {
    const p = await pair();
    await s.acceptInvite(db, p.theirs, await p.link(), { name: 'Appa' });
    await expect(s.viewPlant(db, p.theirs, p.id)).rejects.toThrow(/not on this device/);
    await s.answerRequest(db, p.mine, p.id, p.appa, true);
    expect((await s.viewPlant(db, p.theirs, p.id)).me.name).toBe('Appa');
  });
  it('gives a refused device nothing, and the old link stays dead', async () => {
    const p = await pair();
    const token = await p.link();
    await s.acceptInvite(db, p.theirs, token, { name: 'Stranger' });
    await s.answerRequest(db, p.mine, p.id, p.appa, false);
    await expect(s.viewPlant(db, p.theirs, p.id)).rejects.toThrow();
    expect((await s.viewInvite(db, p.theirs, token)).state).toBe('gone');
  });
  it('cancels an earlier link, refuses the inviter, and expires after seven days', async () => {
    const p = await pair();
    const old = await p.link();
    const token = await p.link();
    expect((await s.viewInvite(db, null, old)).state).toBe('gone');
    await expect(s.acceptInvite(db, p.mine, token, { name: 'Me' })).rejects.toThrow(/already part/);
    vi.useFakeTimers({ now: Date.now() + 7 * 86_400_000 + 1000, toFake: ['Date'] });
    expect((await s.viewInvite(db, null, token)).state).toBe('expired');
    await expect(s.acceptInvite(db, p.theirs, token, { name: 'Appa' })).rejects.toThrow();
    vi.useRealTimers();
  });
});

describe('contact', () => {
  it('one person can grow the plant before anyone joins', async () => {
    const p = await pair();
    expect(await s.logContact(db, p.mine, p.id, { kind: 'conversation', withId: p.appa })).toMatchObject({ result: 'grew', leaves: 3 });
  });
  it('earns once a day, and the second person logging it confirms it', async () => {
    const p = await pair();
    await p.join();
    const talk = { kind: 'conversation', withId: p.appa };
    expect((await s.logContact(db, p.mine, p.id, talk)).result).toBe('grew');
    expect(await s.logContact(db, p.mine, p.id, talk)).toMatchObject({ result: 'fuller', leaves: 0 });
    expect((await s.logContact(db, p.theirs, p.id, { kind: 'conversation', withId: p.me })).result).toBe('confirmed');
    const v = await s.viewPlant(db, p.mine, p.id);
    expect(v.flowers).toHaveLength(1);
    expect(v.flowers[0]).toMatchObject({ open: true, colours: [p.me, p.appa] });
  });
  it('asks only the other person to confirm, and never tells the first one', async () => {
    const p = await pair();
    await p.join();
    await s.logContact(db, p.mine, p.id, { kind: 'conversation', withId: p.appa });
    expect((await s.viewPlant(db, p.mine, p.id)).toConfirm).toEqual([]);
    const [ask] = (await s.viewPlant(db, p.theirs, p.id)).toConfirm;
    await s.confirmEvent(db, p.theirs, p.id, ask!.id);
    await expect(s.confirmEvent(db, p.theirs, p.id, ask!.id)).rejects.toThrow(/already/);
  });
  it('refuses devices outside the circle', async () => {
    const p = await pair();
    const stranger = await device();
    await expect(s.viewPlant(db, stranger, p.id)).rejects.toThrow();
    await expect(s.logContact(db, stranger, p.id, { kind: 'conversation', withId: p.appa })).rejects.toThrow();
  });
});

describe('people who talk every day', () => {
  const talk = (p: { appa: string }) => ({ kind: 'conversation', withId: p.appa });
  it('fills out the day’s flower with each further talk, up to three, and gives no extra leaves', async () => {
    const p = await pair();
    const got = [];
    for (let i = 0; i < 6; i++) got.push((await s.logContact(db, p.mine, p.id, talk(p))).result);
    expect(got).toEqual(['grew', 'fuller', 'fuller', 'fuller', 'already', 'already']);
    const v = await s.viewPlant(db, p.mine, p.id);
    expect(v.flowers).toMatchObject([{ more: 3, open: true }]);
    expect(v.people.reduce((sum, x) => sum + x.leaves, 0)).toBe(3);
    await s.moveTime(db, p.mine, p.id, { days: 1 });
    expect((await s.logContact(db, p.mine, p.id, talk(p))).result).toBe('grew');
  });
  it('can become daily at any time, without sleep, and never loses a reward', async () => {
    const p = await pair();
    await p.join();
    for (let day = 0; day < 9; day++) {
      await s.logContact(db, p.mine, p.id, talk(p));
      await s.moveTime(db, p.mine, p.id, { days: 1 });
    }
    expect((await s.viewPlant(db, p.mine, p.id)).streak).toMatchObject({ best: 2, earned: 2 });
    await s.setRhythm(db, p.theirs, p.id, { rhythm: 'daily' });
    expect(await s.viewPlant(db, p.mine, p.id)).toMatchObject({ rhythm: 'daily', streak: { count: 9, earned: 9 } });
    await s.setRhythm(db, p.mine, p.id, { rhythm: 'weekly' });
    expect((await s.viewPlant(db, p.mine, p.id)).streak).toMatchObject({ best: 2, earned: 9 });
    for (const days of [7, 2, 1]) await s.moveTime(db, p.mine, p.id, { days });
    await s.setRhythm(db, p.mine, p.id, { rhythm: 'daily' });
    expect((await s.viewPlant(db, p.mine, p.id)).plant).toMatchObject({ stage: 'fresh', flowersShown: true });
    for (const days of [2, 2, 2]) await s.moveTime(db, p.mine, p.id, { days });
    expect((await s.viewPlant(db, p.mine, p.id)).plant.stage).toBe('asleep');
  });
  it('lets only people in the plant choose, and only a rhythm it knows', async () => {
    const p = await pair();
    await expect(s.setRhythm(db, await device(), p.id, { rhythm: 'daily' })).rejects.toThrow();
    await expect(s.setRhythm(db, p.mine, p.id, { rhythm: 'hourly' })).rejects.toThrow();
  });
});

describe('demo time', () => {
  it('goes dry, wakes, then shows flowers after a second day', async () => {
    const p = await pair();
    await p.join();
    const talk = () => s.logContact(db, p.mine, p.id, { kind: 'conversation', withId: p.appa });
    const plant = async () => (await s.viewPlant(db, p.mine, p.id)).plant;
    await talk();
    await s.moveTime(db, p.mine, p.id, { to: 'dry' });
    expect(await plant()).toMatchObject({ stage: 'dry', flowersShown: false });
    await talk();
    expect(await plant()).toMatchObject({ stage: 'fresh', flowersShown: false });
    await s.moveTime(db, p.mine, p.id, { days: 1 });
    await talk();
    expect(await plant()).toMatchObject({ stage: 'fresh', flowersShown: true });
  });
  it('cannot move time on a real plant', async () => {
    const p = await pair(false);
    await expect(s.moveTime(db, p.mine, p.id, { days: 7 })).rejects.toThrow(/demo plant/);
    expect((await s.viewPlant(db, p.mine, p.id)).demo).toBeNull();
  });
});

describe('notes', () => {
  const jasmine = 'He said the jasmine plant near the gate has started flowering.';
  it('are private until shared, one at a time, and can be deleted', async () => {
    const p = await pair();
    await p.join();
    const note = await s.createNote(db, p.mine, p.id, { transcript: jasmine, aboutId: p.appa });
    expect(note).toMatchObject({ kind: 'specific', sample: true, question: 'Ask Appa how the jasmine is doing.' });
    expect((await s.viewPlant(db, p.theirs, p.id)).notes).toEqual([]);
    await expect(s.updateNote(db, p.theirs, note.id, { shared: true })).rejects.toThrow();
    await s.updateNote(db, p.mine, note.id, { shared: true });
    expect((await s.viewPlant(db, p.theirs, p.id)).notes[0]).toMatchObject({ mine: false, question: null, sourceWords: null });
    await s.deleteNote(db, p.mine, note.id);
    expect((await s.viewPlant(db, p.theirs, p.id)).notes).toEqual([]);
  });
  it('asks one follow-up when thin, then falls back to a general question', async () => {
    const p = await pair();
    const note = await s.createNote(db, p.mine, p.id, { transcript: 'It was nice.', aboutId: p.appa });
    expect(note).toMatchObject({ status: 'follow_up', question: null });
    expect(await s.answerFollowUp(db, p.mine, note.id, { answer: 'Not sure' })).toMatchObject({ kind: 'general', sourceWords: null });
  });
  it('reads a stand-in question in the reader’s language, and names nobody who has left', async () => {
    const p = await pair();
    await p.join();
    const thin = async () => s.createNote(db, p.mine, p.id, { transcript: 'All good', aboutId: p.appa });
    const [before, after] = [await thin(), await thin()];
    expect((await s.answerFollowUp(db, p.mine, before.id, {})).question).toBe('Ask Appa what made them smile this week.');
    await s.leave(db, p.theirs, p.id);
    expect((await s.answerFollowUp(db, p.mine, after.id, {})).question).toBe('Ask what made them smile this week.');
    const sent: any[] = [];
    vi.stubEnv('SARVAM_API_KEY', 'test');
    vi.stubGlobal('fetch', vi.fn(async (_: string, init: { body: string }) => { sent.push(JSON.parse(init.body)); return Response.json({ audios: ['x'] }); }));
    for (const lang of ['hi', 'ta', undefined]) await s.speakNote(db, p.mine, before.id, { lang });
    expect(sent.map((x) => x.language_code)).toEqual(['hi-IN', 'ta-IN', 'en-IN']);
    expect(sent[1].text).toMatch(/[\u0B80-\u0BFF]/);
  });
  it('rejects a quote the note does not contain, in Tamil too', async () => {
    expect(quoteIsReal('மல்லிகை பூத்திருக்கிறது', 'அப்பா சொன்னார், மல்லிகை பூத்திருக்கிறது!')).toBe(true);
    expect(quoteIsReal('a new dog', jasmine)).toBe(false);
    vi.stubEnv('SARVAM_API_KEY', 'test');
    const reply = { enough_detail: true, question: 'Ask about the dog.', source_words: 'a new dog', follow_up: '' };
    vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] }));
    expect((await suggest({ note: jasmine, answer: null, about: 'Appa' })).kind).toBe('follow_up');
    expect((await suggest({ note: jasmine, answer: 'yes', about: 'Appa' })).kind).toBe('general');
  });
});

describe('pausing and leaving', () => {
  it('a pause stops the clock and is not shown to the other person', async () => {
    const p = await pair();
    await p.join();
    await s.setPaused(db, p.theirs, p.id, true);
    await expect(s.moveTime(db, p.mine, p.id, { to: 'dry' })).rejects.toThrow(/resting/);
    expect(JSON.stringify((await s.viewPlant(db, p.mine, p.id)).people)).not.toMatch(/pause/i);
  });
  it('leaving keeps the flower, erases the name and notes, and closes the door', async () => {
    const p = await pair();
    await p.join();
    await s.logContact(db, p.theirs, p.id, { kind: 'conversation', withId: p.me });
    const note = await s.createNote(db, p.theirs, p.id, { transcript: 'Something private', aboutId: p.me });
    await s.updateNote(db, p.theirs, note.id, { shared: true });
    await s.leave(db, p.theirs, p.id);
    const v = await s.viewPlant(db, p.mine, p.id);
    expect(v.flowers).toHaveLength(1);
    expect(v.notes).toEqual([]);
    expect(v.people.find((x) => x.id === p.appa)).toMatchObject({ name: null, status: 'left' });
    await expect(s.viewPlant(db, p.theirs, p.id)).rejects.toThrow();
    await s.leave(db, p.mine, p.id);
    expect(await s.listPlants(db, p.mine)).toEqual([]);
  });
});

describe('sample family', () => {
  it('any two members flower the common plant', async () => {
    const me = await device();
    const { id } = await s.createSampleFamily(db, me, {});
    const before = (await s.viewPlant(db, me, id)).flowers.length;
    await s.sampleTalk(db, me, id);
    const v = await s.viewPlant(db, me, id);
    expect(v.flowers).toHaveLength(before + 1);
    expect(v.flowers.at(-1)!.colours).toHaveLength(2);
    expect(v.flowers.at(-1)!.colours).not.toContain(v.me.id);
  });
});

describe('voice notes', () => {
  const voice = (n = 100) => ({ bytes: new Uint8Array(n).fill(7), type: 'audio/webm;codecs=opus' });
  it('reaches only the person it is for, and earns one leaf a day', async () => {
    const p = await pair();
    await p.join();
    expect(await s.sendVoice(db, p.mine, p.id, p.appa, voice())).toMatchObject({ result: 'grew', leaves: 1 });
    expect((await s.sendVoice(db, p.mine, p.id, p.appa, voice())).result).toBe('already');
    const [got] = (await s.viewPlant(db, p.theirs, p.id)).voices;
    expect(got).toMatchObject({ from: p.me, to: p.appa, isNew: true });
    expect((await s.playVoice(db, p.theirs, got!.id)).bytes.length).toBe(100);
    await expect(s.playVoice(db, await device(), got!.id)).rejects.toThrow(/no longer available/);
    await expect(s.playVoice(db, null, got!.id)).rejects.toThrow();
    await s.heardVoice(db, p.mine, got!.id); // The sender playing it back is not the listener hearing it.
    expect((await s.viewPlant(db, p.theirs, p.id)).voices[0]!.isNew).toBe(true);
    await s.heardVoice(db, p.theirs, got!.id);
    expect((await s.viewPlant(db, p.theirs, p.id)).voices[0]!.isNew).toBe(false);
  });
  it('is hidden from others in the same family', async () => {
    const [a, b, c] = [await device(), await device(), await device()];
    const { id } = await s.createPlant(db, a, { name: 'All', myName: 'A', theirName: 'B', circle: 'family', rhythm: 'weekly' });
    const { memberId } = await s.addPerson(db, a, id, { name: 'C' });
    const bId = (await s.viewPlant(db, a, id)).people.find((x) => x.name === 'B')!.id;
    for (const [m, d] of [[bId, b], [memberId, c]] as const) {
      await s.acceptInvite(db, d, (await s.createInvite(db, a, id, m, null)).path.slice(3), { name: m === bId ? 'B' : 'C' });
      await s.answerRequest(db, a, id, m, true);
    }
    await s.sendVoice(db, a, id, bId, voice());
    const sent = (await s.viewPlant(db, a, id)).voices[0]!;
    expect((await s.viewPlant(db, c, id)).voices).toEqual([]);
    await expect(s.playVoice(db, c, sent.id)).rejects.toThrow();
    await expect(s.deleteVoice(db, c, sent.id)).rejects.toThrow();
  });
  it('waits for the person to join, and refuses what is not a short recording', async () => {
    const p = await pair();
    await expect(s.sendVoice(db, p.mine, p.id, p.appa, voice())).rejects.toThrow(/not joined/);
    await p.join();
    await expect(s.sendVoice(db, p.mine, p.id, p.me, voice())).rejects.toThrow(/who the voice note is for/);
    await expect(s.sendVoice(db, p.mine, p.id, p.appa, voice(1_500_001))).rejects.toThrow(/too long/);
    await expect(s.sendVoice(db, p.mine, p.id, p.appa, { ...voice(), type: 'text/html' })).rejects.toThrow(/could not be read/);
  });
  it('goes after 30 days, on delete, and when someone leaves', async () => {
    const p = await pair();
    await p.join();
    await s.sendVoice(db, p.mine, p.id, p.appa, voice());
    const { id } = (await s.viewPlant(db, p.mine, p.id)).voices[0]!;
    vi.useFakeTimers({ now: Date.now() + 30 * 86_400_000 + 1000, toFake: ['Date'] });
    await expect(s.playVoice(db, p.theirs, id)).rejects.toThrow();
    vi.useRealTimers();
    await s.deleteVoice(db, p.theirs, id);
    await expect(s.playVoice(db, p.mine, id)).rejects.toThrow();
    await s.sendVoice(db, p.mine, p.id, p.appa, voice());
    await s.leave(db, p.mine, p.id);
    expect((await s.viewPlant(db, p.theirs, p.id)).voices).toEqual([]);
  });
  it('has a daily limit', async () => {
    const p = await pair();
    await p.join();
    for (let i = 0; i < 10; i++) await s.sendVoice(db, p.mine, p.id, p.appa, voice());
    await expect(s.sendVoice(db, p.mine, p.id, p.appa, voice())).rejects.toThrow(/enough voice notes/);
  });
});
