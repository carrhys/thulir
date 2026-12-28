import { afterEach, expect, it, vi } from 'vitest';
import { openEmbedded } from '@/lib/db';
import { generalQuestion } from '@/lib/sarvam';
import { spokenPage } from '@/lib/spoken';
import { SPOKEN } from '@/lib/words/spoken';
import { timeThere } from '@/lib/clock';
import { LANGS, PARTS, firstLang, questionIn, translate, type Words } from '@/lib/words';

const SCRIPT = { ta: /[\u0B80-\u0BFF]/, hi: /[\u0900-\u097F]/ };
const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map(String).sort();

it('has every line in every language, in the right script, with nothing dropped or invented', () => {
  for (const [en, said] of Object.entries(PARTS as Words))
    for (const { code } of LANGS)
      if (code !== 'en') {
        expect(said[code], `${en} (${code})`).toMatch(SCRIPT[code]);
        for (const hole of holes(said[code])) expect(holes(en), `${en} (${code})`).toContain(hole);
        if (holes(en).includes('{name}')) expect(holes(said[code]), `${en} (${code})`).toContain('{name}');
      }
});

it('starts in the phone’s language when the app speaks it', () => {
  expect(firstLang(['en-IN', 'ta-IN'])).toBe('ta');
  expect(firstLang(['hi-IN', 'en-IN'])).toBe('hi');
  expect(firstLang(['fr-FR', 'en-GB'])).toBe('en');
});

it('translates what the server says, with the numbers kept, and leaves the unknown alone', () => {
  expect(translate('hi', 'Something went wrong. Try again.')).toMatch(SCRIPT.hi);
  expect(translate('ta', 'Keep your name under 30 characters.')).toContain('30');
  expect(translate('ta', 'Some new message.')).toBe('Some new message.');
  expect(translate('en', 'Enter your name.')).toBe('Enter your name.');
});

it('has the messages people can run into in every language', () => {
  for (const said of ['That is enough for today. Come back tomorrow.', 'That is enough pages for today. You can still type the words.',
    'Paatti is part of the sample, so nobody would hear it.', 'Paatti is part of the sample, so nobody would see it.', 'Something went wrong here. Try again in a moment.'])
    for (const lang of ['ta', 'hi'] as const) expect(translate(lang, said)).toMatch(SCRIPT[lang]);
});

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('puts its own stand-in questions into the reader’s language, and nobody else’s words', () => {
  for (const about of ['Appa', null]) for (const lang of ['ta', 'hi'] as const) {
    const said = questionIn(lang, generalQuestion(about));
    expect(said).toMatch(SCRIPT[lang]);
    expect(said.includes('Appa')).toBe(about !== null);
  }
  expect(questionIn('ta', 'What is Appa looking forward to?')).toMatch(SCRIPT.ta);
  expect(questionIn('ta', 'When is Appa’s birthday')).toBe('When is Appa’s birthday');
  expect(questionIn('en', generalQuestion(null))).toBe('Ask what made them smile this week.');
});

it('can say every part of the day in every language', () => {
  for (let h = 0; h < 24; h++) {
    const [, ...part] = timeThere(h * 60, 0).time.split(' ');
    expect(Object.keys(PARTS)).toContain(`{clock} ${part.join(' ')}`);
  }
});

it('records the spoken invitation once for each language, and only pages it knows', async () => {
  const db = await openEmbedded();
  vi.stubEnv('SARVAM_API_KEY', '');
  await expect(spokenPage(db, 'invitation', 'ta')).rejects.toThrow(/not connected/);
  vi.stubEnv('SARVAM_API_KEY', 'test');
  const said: any[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_: string, init: { body: string }) => {
    said.push(JSON.parse(init.body));
    return Response.json({ audios: [Buffer.from('mp3').toString('base64')] });
  }));
  for (let i = 0; i < 3; i++) expect(Buffer.from((await spokenPage(db, 'invitation', 'ta')).bytes).toString()).toBe('mp3');
  expect(said).toHaveLength(1);
  expect(said[0]).toMatchObject({ language_code: 'ta-IN', text: SPOKEN.invitation.ta });
  for (const [page, lang] of [['invitation', 'fr'], ['toString', 'ta'], ['anything', 'en']]) await expect(spokenPage(db, page!, lang!)).rejects.toThrow(/Not found/);
});
