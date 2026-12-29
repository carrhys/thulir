import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEmbedded, type Db } from '@/lib/db';
import { SAMPLE_LETTER } from '@/lib/samples';
import { inParts, quoteIsReal, readPage, wordsOnPage } from '@/lib/sarvam';
import * as s from '@/lib/service';
import * as t from '@/lib/stories';

let db: Db;
beforeAll(async () => { db = await openEmbedded(); });
beforeEach(() => vi.stubEnv('SARVAM_API_KEY', ''));
afterEach(() => vi.unstubAllGlobals());

const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const LETTER = 'அன்புள்ள மகனே,\nநலம். மாமரம் நிறைய காய்த்திருக்கிறது.\nஅன்புடன்,\nஅப்பா';
const PAGE = { documents: [{ pages: [{ page_num: 1, blocks: [
  { text: 'மாமரம் நிறைய&nbsp;காய்த்திருக்கிறது.', layout_tag: 'paragraph', reading_order: 2 },
  { text: 'அன்புள்ள மகனே,', layout_tag: 'section-title', reading_order: 1 },
  { text: 'A blue ink signature with a long loop', layout_tag: 'signature', reading_order: 4 },
  { text: 'A photograph of a tree', layout_tag: 'photograph', reading_order: 3 },
] }] }] };

async function family() {
  const device = async () => (await s.newDevice(db)).id;
  const [appa, kavi, meena] = [await device(), await device(), await device()];
  const { id } = await s.createPlant(db, appa, { name: 'Home', myName: 'Appa', theirName: 'Kavi', circle: 'family', rhythm: 'weekly' });
  await s.addPerson(db, appa, id, { name: 'Meena' });
  const who = Object.fromEntries((await s.viewPlant(db, appa, id)).people.map((p) => [p.name!, p.id]));
  for (const [name, d] of [['Kavi', kavi], ['Meena', meena]] as const) {
    const { path } = await s.createInvite(db, appa, id, who[name]!, null);
    await s.acceptInvite(db, d, path.slice(3), { name });
    await s.answerRequest(db, appa, id, who[name]!, true);
  }
  return { id, appa, kavi, meena, who };
}
const share = (f: Awaited<ReturnType<typeof family>>, more = {}) =>
  t.addLetter(db, f.appa, f.id, { words: LETTER, language: 'ta-IN', writer: 'Thatha', hearers: JSON.stringify([f.who.Kavi]), ...more }, PHOTO);

describe('reading a page', () => {
  it('keeps the order and leaves out what nobody wrote', () => {
    expect(wordsOnPage(PAGE)).toBe('அன்புள்ள மகனே,\nமாமரம் நிறைய காய்த்திருக்கிறது.');
    expect(wordsOnPage({ documents: [{ pages: [{ blocks: [{ text: '<table><tr><td>Rice</td><td>2 cups</td></tr><tr><td>Dal &amp; salt</td></tr></table>' }] }] }] })).toBe('Rice 2 cups\nDal & salt');
    expect(wordsOnPage({})).toBe('');
  });
  it('asks Sarvam Vision for handwriting, waits, then collects the words', async () => {
    vi.stubEnv('SARVAM_API_KEY', 'test');
    const seen: string[] = [];
    let form: FormData | undefined;
    const states = ['pending', 'running', 'completed'];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      seen.push(`${init.method ?? 'GET'} ${new URL(url).pathname}`);
      if (url.endsWith('/parse')) { form = init.body as FormData; return Response.json({ job_id: 'j1', status: 'pending' }, { status: 201 }); }
      return Response.json(url.endsWith('/status') ? { status: states.shift() } : PAGE);
    }));
    const got = await readPage(new Blob([PHOTO], { type: 'image/jpeg' }), 'ta-IN', { wait: 1 });
    expect(got).toEqual({ words: wordsOnPage(PAGE), sample: false });
    expect(seen).toEqual(['POST /doc-ai/v1/job/parse', ...Array(3).fill('GET /doc-ai/v1/job/j1/status'), 'GET /doc-ai/v1/job/j1/results']);
    expect(Object.fromEntries([...form!].filter(([k]) => k !== 'file'))).toEqual({ language: 'ta-IN', content_type: 'handwritten', output_format: 'json', model: 'sarvam-vision-v1' });
  });
  it('says so when the page cannot be read or takes too long', async () => {
    vi.stubEnv('SARVAM_API_KEY', 'test');
    let state = 'failed';
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.endsWith('/parse') ? { job_id: 'j' } : { status: state })));
    await expect(readPage(new Blob([PHOTO]), 'ta-IN', { wait: 1 })).rejects.toThrow(/could not be read/);
    state = 'running';
    await expect(readPage(new Blob([PHOTO]), 'ta-IN', { wait: 1, most: 5 })).rejects.toThrow(/too long/);
  });
  it('needs a real photo and a plant of your own', async () => {
    const f = await family();
    await expect(t.readPage(db, f.appa, f.id, { language: 'ta-IN' }, new Uint8Array([1, 2, 3]))).rejects.toThrow(/could not be opened/);
    await expect(t.readPage(db, f.appa, f.id, {}, PHOTO)).rejects.toThrow(/language/);
    await expect(t.readPage(db, (await s.newDevice(db)).id, f.id, { language: 'ta-IN' }, PHOTO)).rejects.toThrow();
    expect(await t.readPage(db, f.appa, f.id, { language: 'ta-IN' }, PHOTO)).toMatchObject({ words: SAMPLE_LETTER.words, sample: true });
  });
});

describe('old letters', () => {
  it('are private, keep their lines, and go when they are removed', async () => {
    const f = await family();
    const { id } = await share(f);
    expect((await s.viewPlant(db, f.kavi, f.id)).stories).toMatchObject([{ id, kind: 'letter', writer: 'Thatha', isNew: true }]);
    expect((await s.viewPlant(db, f.meena, f.id)).stories).toEqual([]);
    for (const which of ['photo', 'own', 'reading'] as const) await expect(t.storyAudio(db, f.meena, f.id, id, which)).rejects.toThrow(/not here/);
    expect(new Uint8Array((await t.storyAudio(db, f.kavi, f.id, id, 'photo')).bytes)).toEqual(PHOTO);
    expect(await t.openStory(db, f.kavi, f.id, id)).toMatchObject({ words: LETTER, audio: null, own: null, canRead: true, toldIn: 'Tamil', photo: `/api/plants/${f.id}/stories/${id}/photo` });
    await expect(t.removeStory(db, f.kavi, f.id, id)).rejects.toThrow(/Only the person/);
    await t.removeStory(db, f.appa, f.id, id);
    await expect(t.storyAudio(db, f.kavi, f.id, id, 'photo')).rejects.toThrow(/not here/);
  });
  it('are read aloud in both languages, and again after the words change', async () => {
    const f = await family();
    const { id } = await share(f);
    vi.stubEnv('SARVAM_API_KEY', 'test');
    const said: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      said.push(body);
      if (url.endsWith('text-to-speech')) return Response.json({ audios: [Buffer.from('mp3').toString('base64')] });
      const system = body.messages[0].content as string;
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content:
        system.startsWith('You name') ? 'மாமரம்' : system.startsWith('You translate') ? 'My dear son,\nI am well. The mango tree is full of fruit.\nWith love,\nAppa'
          : 'WORDS: The mango tree is full of fruit\nASK: Appa, who planted that tree?' } }] });
    }));
    await t.prepareStory(db, f.appa, id);
    const open = await t.openStory(db, f.kavi, f.id, id);
    expect(open.own).toMatchObject({ language: 'Tamil', words: LETTER, audio: `/api/plants/${f.id}/stories/${id}/own` });
    expect(open.other).toMatchObject({ language: 'English', question: 'Appa, who planted that tree?', audio: `/api/plants/${f.id}/stories/${id}/reading` });
    expect(said.find((b) => b.messages?.[0].content.startsWith('You translate')).messages[0].content).toContain('The writer is Thatha');
    expect((await t.storyAudio(db, f.kavi, f.id, id, 'own')).type).toBe('audio/mpeg');
    await t.editWords(db, f.appa, f.id, id, { words: `${LETTER}\nசென்னை` });
    expect(await t.openStory(db, f.kavi, f.id, id)).toMatchObject({ own: null, other: null });
    expect((await t.read(db, f.kavi, f.id, id, true)).words).toContain('சென்னை');
  });
  it('cannot be read aloud where a story is meant, or in a language Bulbul does not speak', async () => {
    const f = await family();
    const story = await t.addStory(db, f.appa, f.id, { words: 'Hello there', hearers: JSON.stringify([f.who.Kavi]) }, { bytes: PHOTO, type: 'audio/webm' });
    await expect(t.read(db, f.kavi, f.id, story.id, true)).rejects.toThrow(/nothing to read/);
    const { id } = await share(f, { words: 'اسلام علیکم', language: 'ur-IN' });
    expect((await t.openStory(db, f.kavi, f.id, id)).canRead).toBe(false);
    await expect(t.read(db, f.kavi, f.id, id, true)).rejects.toThrow(/no reading voice/);
  });
  it('has a sample whose question quotes the letter', () => {
    expect(quoteIsReal(SAMPLE_LETTER.english.sourceWords, SAMPLE_LETTER.english.words)).toBe(true);
  });
  it('splits a long page where sentences end and loses nothing', () => {
    const long = Array.from({ length: 200 }, (_, i) => `Sentence number ${i} is here.`).join(' ');
    const parts = inParts(long, 500);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(500);
    expect(parts.join(' ')).toBe(long);
    expect(parts.slice(0, -1).every((p) => p.endsWith('.'))).toBe(true);
  });
});
